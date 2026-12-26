import { createHash, randomUUID } from "node:crypto";
import { LOCAL_ACCOUNT_DOMAIN } from "@financeos/core";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, createEmailVerificationToken, getSessionFromCtx } from "better-auth/api";
import { admin, twoFactor } from "better-auth/plugins";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { authAccounts, authRateLimits, rateLimits, sessions, twoFactors, userSettings, users, verifications } from "../db/schema/index.js";
import { env, requireEmailVerification } from "../env.js";
import { type Locale, localeForUser, localeFromCookieHeader, pick } from "../i18n/locale.js";
import { appLink, type EmailMessage, isolateIn, sendEmail } from "../modules/system/email.service.js";
import { PlatformAuditService } from "../modules/system/platform-audit.service.js";
import { hit } from "../modules/system/rate-limit.js";
import { provisionUser } from "../modules/workspaces/provisioning.js";

/** What the sign-in and sign-up pages should offer; served by GET /api/auth-options. */
export const authFeatures = {
  signUpEnabled: env.ALLOW_SIGN_UP,
  googleEnabled: Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()),
  emailVerificationRequired: requireEmailVerification,
} as const;

/** Every email Better Auth sends goes through here, so tests can capture them. */
export const authMail = { send: (message: EmailMessage) => sendEmail(message) };

const VERIFICATION_TTL_SECONDS = 60 * 60 * 24;
const RESET_TTL_SECONDS = 60 * 60;

function greeting(locale: Locale, name: string | null | undefined) {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return pick(locale, { en: `Hi ${first || "there"},`, ar: first ? `مرحباً ${first}،` : "مرحباً،" });
}

/**
 * The language of an email to someone at the other end of this request: the
 * one they saved, or else the one on their screen. At sign-up nothing is
 * saved yet (Better Auth sends the link before the account is provisioned).
 */
export async function mailLocale(userId: string, request: Request | undefined): Promise<Locale> {
  const [row] = await db
    .select({ preferences: userSettings.preferences })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .catch(() => []);
  return row?.preferences?.locale ?? localeFromCookieHeader(request?.headers.get("cookie"));
}

const isSafePath = (path: string | null | undefined): path is string => Boolean(path?.startsWith("/") && !path.startsWith("//"));

/** The claims of a Better Auth email token (a JWT): which kind of link it is. */
function tokenClaims(token: string): { email?: string; updateTo?: string; requestType?: string } {
  try {
    const payload = token.split(".")[1];
    return payload ? (JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/**
 * Better Auth's email links verify at /api/auth/verify-email and then redirect
 * to their callbackURL. Every link lands on our /verify-email page with a
 * status saying what happened; where the person was headed is kept as `next`.
 * On failure Better Auth appends `error=` to the same URL.
 */
function landOn(url: string, status: "verified" | "change-confirmed" | "email-changed") {
  const link = new URL(url);
  const original = link.searchParams.get("callbackURL");
  // A second link in a chain (change email) already points at our page: keep its `next`.
  const next = original?.startsWith("/verify-email") ? new URL(original, env.APP_URL).searchParams.get("next") : original;
  const target = new URLSearchParams({ status });
  if (isSafePath(next) && next !== "/") target.set("next", next);
  link.searchParams.set("callbackURL", `/verify-email?${target.toString()}`);
  return link.toString();
}

function clientIp(headers: Headers | undefined | null): string | null {
  const forwarded = headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers?.get("x-real-ip") || null;
}

// Platform admin actions taken through Better Auth's admin plugin, recorded in
// the platform audit log after they succeed.
const ADMIN_ACTIONS: Record<string, string> = {
  "/admin/ban-user": "user.banned",
  "/admin/unban-user": "user.unbanned",
  "/admin/set-role": "user.role_changed",
  "/admin/impersonate-user": "user.impersonated",
  "/admin/stop-impersonating": "user.impersonation_stopped",
  "/admin/revoke-user-sessions": "user.sessions_revoked",
  "/admin/revoke-user-session": "user.session_revoked",
  "/admin/remove-user": "user.removed",
  "/admin/set-user-password": "user.password_set",
  "/admin/update-user": "user.updated",
  "/admin/create-user": "user.created",
};

const platformAudit = new PlatformAuditService();

/**
 * Sign-in attempts per account, on top of the per-address limits below: a
 * guesser with many addresses (or a made-up X-Forwarded-For) still gets only
 * this many tries at one password. Counted for unknown accounts too, so the
 * answer does not say which exist.
 */
const ACCOUNT_SIGN_IN = { limit: 20, windowSeconds: 15 * 60 };

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const signInKey = (email: string) => `sign-in:${sha256(email.trim().toLowerCase())}`;

function emailIn(body: unknown): string | null {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === "string" ? email : null;
}

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/** The password hash of an account that signs in with a password. */
async function credentialOf(email: string): Promise<string | null> {
  const [row] = await db
    .select({ password: authAccounts.password })
    .from(authAccounts)
    .innerJoin(users, eq(users.id, authAccounts.userId))
    .where(and(eq(users.email, email.trim().toLowerCase()), eq(authAccounts.providerId, "credential")));
  return row?.password ?? null;
}

/**
 * A browser that signed in to this account before keeps a signed cookie, and
 * its attempts are counted apart: strangers guessing at the account use up
 * their own tries, not the owner's. The cookie names the password it was
 * earned with, so it is worth nothing for another account or after the
 * password changes, and nobody gains extra guesses at a password they don't know.
 */
const KNOWN_DEVICE_DAYS = 180;
const deviceCookie = (ctx: HookContext, email: string) =>
  ctx.context.createAuthCookie(`known_device_${sha256(email.trim().toLowerCase()).slice(0, 16)}`, { maxAge: KNOWN_DEVICE_DAYS * 86_400 });

async function knownDevice(ctx: HookContext, email: string): Promise<string | null> {
  const value = await ctx.getSignedCookie(deviceCookie(ctx, email).name, ctx.context.secret);
  if (!value) return null;
  const [device, mark] = value.split(".");
  const credential = await credentialOf(email);
  return device && credential && mark === sha256(credential) ? device : null;
}

async function rememberDevice(ctx: HookContext, email: string, device: string = randomUUID()) {
  const credential = await credentialOf(email);
  if (!credential) return;
  const cookie = deviceCookie(ctx, email);
  await ctx.setSignedCookie(cookie.name, `${device}.${sha256(credential)}`, ctx.context.secret, cookie.attributes);
}

const attemptsKey = (email: string, device: string | null) => (device ? `sign-in-device:${device}` : signInKey(email));

const isLocalAccount = (email: string) => email.trim().toLowerCase().endsWith(`@${LOCAL_ACCOUNT_DOMAIN}`);

/** What a platform admin looking at someone's account may not change about it. */
const changesAccount = (path: string) =>
  path.startsWith("/two-factor/") ||
  ["/update-user", "/change-email", "/change-password", "/set-password", "/delete-user", "/link-social", "/unlink-account"].includes(path) ||
  path.startsWith("/revoke-");

/** Admin actions that end an administrator's access, their impersonation sessions included. */
const ENDS_ADMIN_ACCESS = ["/admin/ban-user", "/admin/set-role", "/admin/revoke-user-sessions"];

/** The last step of changing email: the new address proves it exists. */
async function sendNewAddressLink(to: string, url: string, locale: Locale) {
  await authMail.send({
    to,
    locale,
    subject: pick(locale, { en: "Confirm your new email address", ar: "أكّد عنوان بريدك الجديد" }),
    heading: pick(locale, { en: "Confirm your new email address", ar: "أكّد عنوان بريدك الجديد" }),
    paragraphs: [
      pick(locale, {
        en: `Confirm ${to} as the new sign-in address of your FinanceOS account.`,
        ar: `أكّد أنك تريد الدخول إلى حسابك في FinanceOS بالبريد ${isolateIn(locale, to)} من الآن.`,
      }),
    ],
    action: { label: pick(locale, { en: "Confirm new email", ar: "أكّد البريد الجديد" }), url: landOn(url, "email-changed") },
    footnote: pick(locale, {
      en: "This link expires in 24 hours. Until you confirm, you keep signing in with your current address.",
      ar: "يعمل هذا الرابط لمدة 24 ساعة. وحتى تؤكد، ادخل ببريدك الحالي.",
    }),
  });
}

type SessionLike = { user: { id: string; email: string }; session: { impersonatedBy?: string | null } } | null | undefined;

async function recordAdminAction(input: {
  path: string;
  body: Record<string, unknown> | undefined;
  session: SessionLike;
  returned: unknown;
  headers: Headers | undefined | null;
}) {
  const action = ADMIN_ACTIONS[input.path];
  if (!action || !input.returned || input.returned instanceof Error) return;
  const body = input.body ?? {};
  const returnedUser = (input.returned as { user?: { id?: string; email?: string } }).user;
  let actorId = input.session?.user.id ?? null;
  let actorEmail = input.session?.user.email ?? null;
  let targetId = typeof body.userId === "string" ? body.userId : (returnedUser?.id ?? null);
  if (input.path === "/admin/stop-impersonating") {
    // The session here is the impersonation one: its user is the target, the admin is the actor.
    targetId = input.session?.user.id ?? null;
    actorId = input.session?.session.impersonatedBy ?? returnedUser?.id ?? null;
    actorEmail = returnedUser?.email ?? null;
  }
  const details: Record<string, unknown> = {};
  if (input.path === "/admin/ban-user") Object.assign(details, { reason: body.banReason ?? null, expiresInSeconds: body.banExpiresIn ?? null });
  if (input.path === "/admin/set-role") details.role = body.role;
  if (input.path === "/admin/update-user" && body.data && typeof body.data === "object") details.fields = Object.keys(body.data);
  if (input.path === "/admin/create-user") details.role = body.role ?? "user";
  if (targetId && input.path !== "/admin/remove-user") {
    const [target] = await db.select({ email: users.email }).from(users).where(eq(users.id, targetId));
    if (target) details.targetEmail = target.email;
  }
  try {
    await platformAudit.record({ actorId, actorEmail, action, targetType: "user", targetId, details, ip: clientIp(input.headers) });
  } catch (error) {
    // The action already happened; a missing audit row must not turn it into an error.
    console.error(`Could not record platform audit "${action}":`, error);
  }
}

/** New accounts see the first-run setup; accounts from before it existed are never sent there. */
async function markOnboardingPending(userId: string, locale: Locale) {
  // English is the default and needs no record; the web app saves a later choice.
  const start = { onboarded: false, ...(locale === "en" ? {} : { locale }) };
  await db
    .update(userSettings)
    .set({ preferences: sql`${userSettings.preferences} || ${JSON.stringify(start)}::jsonb` })
    .where(eq(userSettings.userId, userId));
}

/**
 * Better Auth runs inside the Nest process at /api/auth/*. The web app proxies
 * /api to this server, so the session cookie is first-party on the app origin.
 */
export const auth = betterAuth({
  appName: "FinanceOS",
  baseURL: env.APP_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: authAccounts,
      verification: verifications,
      twoFactor: twoFactors,
      rateLimit: authRateLimits,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    // With verification required Better Auth skips this: sign-up ends at "check your email".
    autoSignIn: true,
    disableSignUp: !env.ALLOW_SIGN_UP,
    requireEmailVerification,
    resetPasswordTokenExpiresIn: RESET_TTL_SECONDS,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, token }, request) => {
      const locale = await mailLocale(user.id, request);
      await authMail.send({
        to: user.email,
        locale,
        subject: pick(locale, { en: "Reset your FinanceOS password", ar: "تغيير كلمة مرور حسابك في FinanceOS" }),
        preview: pick(locale, { en: "Choose a new password for your account.", ar: "اختر كلمة مرور جديدة لحسابك." }),
        heading: pick(locale, { en: "Reset your password", ar: "تغيير كلمة المرور" }),
        paragraphs: [
          greeting(locale, user.name),
          pick(locale, {
            en: "We got a request to reset the password of your FinanceOS account. Choose a new one with the button below.",
            ar: "وصلنا طلب لتغيير كلمة مرور حسابك في FinanceOS. اضغط الزر أدناه لاختيار كلمة مرور جديدة.",
          }),
        ],
        action: {
          label: pick(locale, { en: "Choose a new password", ar: "اختر كلمة مرور جديدة" }),
          url: appLink(`/reset-password?token=${encodeURIComponent(token)}`),
        },
        footnote: pick(locale, {
          en: "This link works once and expires in 1 hour. If you did not ask for a reset, ignore this email: your password stays the same.",
          ar: "يعمل هذا الرابط مرة واحدة ولمدة ساعة. إذا لم تطلب ذلك، فتجاهل هذه الرسالة، وستبقى كلمة مرورك كما هي.",
        }),
      });
    },
    onPasswordReset: async ({ user }, request) => {
      // Whoever holds the emailed link owns the account: earlier wrong guesses no longer keep them out.
      await db.delete(rateLimits).where(eq(rateLimits.key, signInKey(user.email)));
      const locale = await mailLocale(user.id, request);
      await authMail.send({
        to: user.email,
        locale,
        subject: pick(locale, { en: "Your FinanceOS password was changed", ar: "تم تغيير كلمة مرور حسابك في FinanceOS" }),
        heading: pick(locale, { en: "Your password was changed", ar: "تم تغيير كلمة المرور" }),
        paragraphs: [
          greeting(locale, user.name),
          pick(locale, {
            en: "The password of your FinanceOS account was just reset, and every device was signed out.",
            ar: "تغيّرت كلمة مرور حسابك في FinanceOS الآن، وأخرجنا حسابك من كل الأجهزة.",
          }),
          pick(locale, {
            en: "If this was not you, reset your password again right away and tell us.",
            ar: "إذا لم تكن أنت من غيّرها، فغيّر كلمة المرور فوراً وأخبرنا.",
          }),
        ],
        action: { label: pick(locale, { en: "Sign in", ar: "تسجيل الدخول" }), url: appLink("/sign-in") },
        ...(env.SUPPORT_EMAIL
          ? {
              footnote: pick(locale, { en: `Questions? Write to ${env.SUPPORT_EMAIL}.`, ar: `لديك سؤال؟ راسلنا على ${env.SUPPORT_EMAIL}.` }),
            }
          : {}),
      });
    },
    onExistingUserSignUp: async ({ user }) => {
      const locale = await localeForUser(user.id);
      await authMail.send({
        to: user.email,
        locale,
        subject: pick(locale, { en: "You already have a FinanceOS account", ar: "لديك حساب FinanceOS بالفعل" }),
        heading: pick(locale, { en: "You already have an account", ar: "لديك حساب بالفعل" }),
        paragraphs: [
          pick(locale, {
            en: "Someone tried to create a FinanceOS account with this email address, but it already has one.",
            ar: "حاول شخص إنشاء حساب في FinanceOS بهذا البريد الإلكتروني، لكن يوجد حساب مسجّل به من قبل.",
          }),
          pick(locale, {
            en: "If that was you, sign in instead, or reset your password if you have forgotten it.",
            ar: "إذا كنت أنت، فسجّل الدخول. وإذا نسيت كلمة المرور، فاختر كلمة جديدة.",
          }),
        ],
        action: { label: pick(locale, { en: "Sign in", ar: "تسجيل الدخول" }), url: appLink("/sign-in") },
        footnote: pick(locale, {
          en: "If this was not you, you can ignore this email. Nothing has changed.",
          ar: "إذا لم تكن أنت، فتجاهل هذه الرسالة. لم يتغيّر شيء.",
        }),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: VERIFICATION_TTL_SECONDS,
    sendVerificationEmail: async ({ user, url, token }, request) => {
      const claims = tokenClaims(token);
      const locale = await mailLocale(user.id, request);
      if (claims.updateTo && claims.requestType === "change-email-verification") {
        await sendNewAddressLink(claims.updateTo, url, locale);
        return;
      }
      await authMail.send({
        to: user.email,
        locale,
        subject: pick(locale, { en: "Verify your email for FinanceOS", ar: "أكّد بريدك الإلكتروني في FinanceOS" }),
        preview: pick(locale, { en: "One click to finish setting up your account.", ar: "ضغطة واحدة ويصبح حسابك جاهزاً." }),
        heading: pick(locale, { en: "Confirm your email address", ar: "أكّد عنوان بريدك الإلكتروني" }),
        paragraphs: [
          greeting(locale, user.name),
          pick(locale, {
            en: "Confirm this is your email address to finish setting up FinanceOS.",
            ar: "اضغط الزر أدناه لتؤكد أن هذا بريدك، فيصبح حسابك جاهزاً.",
          }),
        ],
        action: { label: pick(locale, { en: "Verify email", ar: "تأكيد البريد" }), url: landOn(url, "verified") },
        footnote: pick(locale, {
          en: "This link expires in 24 hours. If you did not create a FinanceOS account, you can ignore this email.",
          ar: "يعمل هذا الرابط لمدة 24 ساعة. إذا لم تنشئ حساباً في FinanceOS، فتجاهل هذه الرسالة.",
        }),
      });
    },
  },
  user: {
    changeEmail: {
      enabled: true,
      // A verified address approves the change first; the new address then confirms it.
      sendChangeEmailConfirmation: async ({ user, newEmail, url }, request) => {
        const locale = await mailLocale(user.id, request);
        // A username has no inbox to approve from. The password was checked instead (see hooks.before).
        if (isLocalAccount(user.email)) {
          const link = new URL(url);
          const requestType = "change-email-verification";
          link.searchParams.set(
            "token",
            await createEmailVerificationToken(env.BETTER_AUTH_SECRET, user.email, newEmail, VERIFICATION_TTL_SECONDS, { requestType }),
          );
          await sendNewAddressLink(newEmail, link.toString(), locale);
          return;
        }
        await authMail.send({
          to: user.email,
          locale,
          subject: pick(locale, { en: "Approve your email change", ar: "وافق على تغيير بريدك الإلكتروني" }),
          heading: pick(locale, { en: "Approve your email change", ar: "وافق على تغيير بريدك الإلكتروني" }),
          paragraphs: [
            greeting(locale, user.name),
            pick(locale, {
              en: "Someone, hopefully you, asked to change the sign-in email of your FinanceOS account. If this was you, approve it below and we will send a last link to the new address.",
              ar: "وصلنا طلب لتغيير البريد الإلكتروني لحسابك في FinanceOS. إذا كنت أنت من طلب ذلك، فاضغط الزر أدناه، وسنرسل رابطاً أخيراً إلى البريد الجديد.",
            }),
          ],
          details: [
            { label: pick(locale, { en: "Current email", ar: "البريد الحالي" }), value: user.email },
            { label: pick(locale, { en: "New email", ar: "البريد الجديد" }), value: newEmail },
          ],
          action: { label: pick(locale, { en: "Approve the change", ar: "وافق على التغيير" }), url: landOn(url, "change-confirmed") },
          footnote: pick(locale, {
            en: "If you did not ask for this, ignore this email and consider changing your password. Your email stays the same.",
            ar: "إذا لم تطلب ذلك، فتجاهل هذه الرسالة، والأفضل أن تغيّر كلمة المرور. سيبقى بريدك كما هو.",
          }),
        });
      },
    },
  },
  socialProviders: authFeatures.googleEnabled
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID as string,
          clientSecret: env.GOOGLE_CLIENT_SECRET as string,
          disableSignUp: !env.ALLOW_SIGN_UP,
        },
      }
    : {},
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },
  rateLimit: {
    enabled: true,
    // Shared by every API instance, not per process.
    storage: "database",
    modelName: "rateLimit",
    window: 60,
    max: 120,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 15 * 60, max: 5 },
      "/forget-password": { window: 15 * 60, max: 5 },
      "/reset-password": { window: 15 * 60, max: 10 },
      "/send-verification-email": { window: 5 * 60, max: 3 },
      "/change-email": { window: 15 * 60, max: 5 },
      "/two-factor/*": { window: 60, max: 6 },
    },
  },
  advanced: {
    cookiePrefix: "ew",
    useSecureCookies: env.NODE_ENV === "production",
  },
  plugins: [admin({ defaultRole: "user", adminRoles: ["admin"] }), twoFactor({ issuer: "FinanceOS" })],
  hooks: {
    // Deleting a user must also stop their paid plan and delete the workspaces they own alone:
    // that happens in DELETE /api/admin/users/:id, not in the plugin's bare delete.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/admin/remove-user") {
        throw new APIError("FORBIDDEN", {
          message: "Delete users from Admin → Users (DELETE /api/admin/users/:id), which also cleans up their workspaces and plan.",
        });
      }
      if (ctx.path === "/sign-in/email") {
        const email = emailIn(ctx.body);
        const key = email && attemptsKey(email, await knownDevice(ctx, email));
        if (key && !(await hit(key, ACCOUNT_SIGN_IN.limit, ACCOUNT_SIGN_IN.windowSeconds))) {
          throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts for this account. Try again in 15 minutes." });
        }
      }
      if (changesAccount(ctx.path)) {
        const current = (await getSessionFromCtx(ctx, { disableRefresh: true })) as SessionLike;
        if (current?.session.impersonatedBy) {
          throw new APIError("FORBIDDEN", { message: "You opened someone else's account to look at it. You can't change anything in it." });
        }
        // Nobody can approve the change from a username's address, so the password proves who is asking.
        if (ctx.path === "/change-email" && current && isLocalAccount(current.user.email)) {
          const password = (ctx.body as { currentPassword?: unknown } | undefined)?.currentPassword;
          const hash = await credentialOf(current.user.email);
          if (typeof password !== "string" || !hash || !(await ctx.context.password.verify({ hash, password }))) {
            throw new APIError("BAD_REQUEST", { message: "Invalid password", code: "INVALID_PASSWORD" });
          }
        }
      }
      // Username addresses belong to accounts the installation creates; nobody can prove they own one.
      if (ctx.path === "/sign-up/email" && isLocalAccount(String(ctx.body?.email))) {
        throw new APIError("BAD_REQUEST", { message: "Use your own email address to sign up." });
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      const succeeded = !(ctx.context.returned instanceof Error);
      if (ctx.path === "/sign-in/email" && succeeded) {
        const email = emailIn(ctx.body);
        if (email) {
          const device = await knownDevice(ctx, email);
          // Only this browser's own mistakes: the owner signing in must not give strangers new guesses.
          await db.delete(rateLimits).where(eq(rateLimits.key, attemptsKey(email, device)));
          await rememberDevice(ctx, email, device ?? undefined);
        }
      }
      // The new password makes the old mark worthless; the browser that changed it stays known.
      const owner = (ctx.context.session as SessionLike)?.user.email;
      if (ctx.path === "/change-password" && succeeded && owner) await rememberDevice(ctx, owner);
      const target = (ctx.body as { userId?: unknown } | undefined)?.userId;
      if (ENDS_ADMIN_ACCESS.includes(ctx.path) && succeeded && typeof target === "string") {
        await db.delete(sessions).where(eq(sessions.impersonatedBy, target));
      }
      if (!ADMIN_ACTIONS[ctx.path]) return;
      await recordAdminAction({
        path: ctx.path,
        body: ctx.body as Record<string, unknown> | undefined,
        session: ctx.context.session as SessionLike,
        returned: ctx.context.returned,
        headers: ctx.headers ?? ctx.request?.headers,
      });
    }),
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user, context) => {
          await provisionUser({ id: user.id, email: user.email, name: user.name });
          // An account an admin creates is not in the language of the admin's screen.
          const own = !context?.path?.startsWith("/admin/");
          const cookie = (context?.headers ?? context?.request?.headers)?.get("cookie");
          await markOnboardingPending(user.id, localeFromCookieHeader(own ? cookie : null));
        },
      },
    },
  },
});

export type Auth = typeof auth;
