"use client";

import { accountEmail } from "@financeos/core";
import { CircleCheck, Info, MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type AuthOptions, authClient, safeNext, signIn, signUp } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";

const linkClass = "text-foreground underline-offset-4 hover:underline";

/** Title and one line under it, the same on every auth screen. */
export function AuthHeader({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div>
      <h1 className="text-lg font-semibold">{title}</h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

/** A tinted message box: errors, confirmations, things to know. */
export function AuthNotice({ tone = "info", children, className }: { tone?: "info" | "success" | "error"; children: ReactNode; className?: string }) {
  const Icon = tone === "error" ? TriangleAlert : tone === "success" ? CircleCheck : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2 rounded-lg px-3 py-2 text-sm",
        tone === "error" && "bg-destructive/8 text-destructive-foreground",
        tone === "success" && "bg-success/8 text-success-foreground",
        tone === "info" && "bg-muted text-foreground",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0 opacity-80" />
      <div className="min-w-0 space-y-1">{children}</div>
    </div>
  );
}

/** The user-facing version of a Better Auth error. */
export function authErrorMessage(
  error: { code?: string; message?: string; status?: number } | null | undefined,
  fallback: string,
  t: (key: import("@/lib/i18n").MessageKey) => string,
): string {
  if (!error) return fallback;
  if (error.status === 429) return t("public.auth.errorTooMany");
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return t("public.auth.errorMismatch");
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return t("public.auth.errorExists");
    case "PASSWORD_TOO_SHORT":
      return t("public.auth.errorShort");
    case "PASSWORD_TOO_LONG":
      return t("public.auth.errorLong");
    case "BANNED_USER":
      return t("public.auth.errorBanned");
    case "EMAIL_PASSWORD_SIGN_UP_DISABLED":
      return t("public.auth.errorClosed");
    default:
      return fallback;
  }
}

/** "Send a new link" for an address that still needs verifying. */
export function ResendVerification({ email, next, label }: { email: string; next?: string; label?: string }) {
  const { t } = useLocale();
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const resend = async () => {
    setState("busy");
    setError(null);
    const result = await authClient.sendVerificationEmail({ email, callbackURL: next ?? "/" });
    if (result.error) {
      setState("idle");
      setError(authErrorMessage(result.error, t("public.auth.errorEmail"), t));
      return;
    }
    setState("sent");
  };
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" className="w-full" loading={state === "busy"} disabled={state === "sent"} onClick={() => void resend()}>
        {state === "sent" ? (
          <>
            <MailCheck className="size-4" /> {t("public.auth.sentCheck")}
          </>
        ) : (
          (label ?? t("public.auth.sendLink"))
        )}
      </Button>
      {error && <p className="text-xs text-destructive-foreground">{error}</p>}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z" />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.29 14.28a7.2 7.2 0 0 1 0-4.56V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z" />
    </svg>
  );
}

/** "Continue with Google": shown only when the server has Google credentials. */
export function GoogleButton({ next, label }: { next: string; label?: string }) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    const result = await signIn.social({ provider: "google", callbackURL: next, errorCallbackURL: "/sign-in" });
    // On success the browser is already on its way to Google.
    if (result.error) {
      setBusy(false);
      setError(authErrorMessage(result.error, t("public.auth.errorGoogle"), t));
    }
  };
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" className="w-full" loading={busy} onClick={() => void start()}>
        <GoogleMark /> {label ?? t("public.auth.googleContinue")}
      </Button>
      {error && <p className="text-xs text-destructive-foreground">{error}</p>}
    </div>
  );
}

function OrDivider() {
  const { t } = useLocale();
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {/** localized conjunction */}
      {t("public.auth.or")}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

// Messages for query parameters other screens send people here with.
const SIGN_IN_NOTICES: Record<string, { tone: "info" | "success" | "error"; textKey: "public.auth.deleted" | "public.auth.resetNotice" }> = {
  deleted: { tone: "info", textKey: "public.auth.deleted" },
  reset: { tone: "success", textKey: "public.auth.resetNotice" },
};

// Google's and Better Auth's codes for the failures people actually meet; the rest show their code.
const OAUTH_ERRORS = {
  access_denied: "public.auth.googleCancelled",
  signup_disabled: "public.auth.errorClosed",
  banned: "public.auth.errorBanned",
} as const;

const DEFAULT_OPTIONS: AuthOptions = { signUpEnabled: true, googleEnabled: false, emailVerificationRequired: false };

export function AuthForm({ mode, options = DEFAULT_OPTIONS }: { mode: "sign-in" | "sign-up"; options?: AuthOptions }) {
  const { t, locale } = useLocale();
  const id = useId();
  const router = useRouter();
  const params = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Signed up, waiting for the verification link; or signed in but not verified yet.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const destination = safeNext(params.get("next"));
  const notice = mode === "sign-in" ? Object.entries(SIGN_IN_NOTICES).find(([key]) => params.has(key))?.[1] : undefined;
  const oauthError = mode === "sign-in" ? params.get("error") : null;
  const oauthErrorKey = oauthError ? OAUTH_ERRORS[oauthError.toLowerCase() as keyof typeof OAUTH_ERRORS] : undefined;
  const withNext = (path: string) => (destination === "/" ? path : `${path}?next=${encodeURIComponent(destination)}`);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    if (mode === "sign-in") {
      const result = await signIn.email({ email: accountEmail(email), password });
      setBusy(false);
      if (result.error) {
        if (result.error.code === "EMAIL_NOT_VERIFIED") return setPendingEmail(accountEmail(email));
        return setError(authErrorMessage(result.error, t("public.auth.errorGeneric"), t));
      }
      if ((result.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        router.push(`/two-factor?next=${encodeURIComponent(destination)}`);
        return;
      }
    } else {
      const result = await signUp.email({ name: name.trim() || email.split("@")[0] || "You", email, password, callbackURL: destination });
      setBusy(false);
      if (result.error) return setError(authErrorMessage(result.error, t("public.auth.errorGeneric"), t));
      // No session means the email has to be verified first.
      if (!result.data?.token) return setPendingEmail(email);
    }
    router.push(destination);
    router.refresh();
  };

  if (pendingEmail) {
    return (
      <div className="space-y-4">
        <span className="flex size-10 items-center justify-center rounded-xl bg-info/10 text-info-foreground">
          <MailCheck className="size-5" />
        </span>
        <AuthHeader
          title={mode === "sign-up" ? t("public.auth.checkInbox") : t("public.auth.verifyFirst")}
          description={
            <>
              {mode === "sign-up" ? `${t("public.auth.verificationSent")} ` : `${t("public.auth.confirmEmail")} `}
              <bdi className="font-medium text-foreground">{pendingEmail}</bdi>.{" "}
              {mode === "sign-up" ? t("public.auth.finishAccount") : t("public.auth.openLink")}
            </>
          }
        />
        <ResendVerification email={pendingEmail} next={destination} label={mode === "sign-up" ? t("public.auth.resend") : t("public.auth.sendLink")} />
        <p className="text-xs text-muted-foreground">{t("public.auth.inboxHint")}</p>
        <button
          type="button"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          onClick={() => {
            setPendingEmail(null);
            setPassword("");
          }}
        >
          {mode === "sign-up" ? t("public.auth.differentEmail") : t("public.auth.backSignIn")}
        </button>
      </div>
    );
  }

  if (mode === "sign-up" && !options.signUpEnabled) {
    return (
      <div className="space-y-4">
        <AuthHeader title={t("public.auth.closed")} description={t("public.auth.closedDescription")} />
        <p className="text-sm text-muted-foreground">
          {t("public.auth.invited")}{" "}
          <Link href={withNext("/sign-in")} className={linkClass}>
            {t("public.auth.signIn")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <AuthHeader
        title={mode === "sign-in" ? t("public.auth.welcome") : t("public.auth.signUp")}
        description={mode === "sign-in" ? t("public.auth.books") : t("public.auth.workspaceIntro")}
      />
      {notice && <AuthNotice tone={notice.tone}>{t(notice.textKey)}</AuthNotice>}
      {oauthError && (
        <AuthNotice tone="error">
          {oauthErrorKey ? t(oauthErrorKey) : t("public.auth.googleError", { error: isolateText(oauthError.replace(/_/g, " ").toLowerCase()) })}
        </AuthNotice>
      )}
      {options.googleEnabled && (
        <>
          <GoogleButton next={destination} label={mode === "sign-up" ? t("public.auth.googleSignUp") : t("public.auth.googleContinue")} />
          <OrDivider />
        </>
      )}
      {mode === "sign-up" && (
        <div className="space-y-1">
          <Label htmlFor={`${id}-name`}>{t("public.auth.name")}</Label>
          <Input id={`${id}-name`} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      <div className="space-y-1">
        <Label htmlFor={`${id}-email`}>{t(mode === "sign-in" ? "public.auth.emailOrUsername" : "public.auth.email")}</Label>
        <Input
          id={`${id}-email`}
          type={mode === "sign-in" ? "text" : "email"}
          dir="ltr"
          autoCapitalize="none"
          autoComplete={mode === "sign-in" ? "username" : "email"}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={`${id}-password`}>{t("public.auth.password")}</Label>
          {mode === "sign-in" && (
            <Link href="/forgot-password" className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {t("public.auth.forgot")}
            </Link>
          )}
        </div>
        <Input
          id={`${id}-password`}
          type="password"
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          required
          // Only new passwords have a length rule; an existing one is whatever it is.
          minLength={mode === "sign-in" ? undefined : 10}
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {mode === "sign-up" && <p className="text-xs text-muted-foreground">{t("public.auth.minPassword")}</p>}
      </div>
      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      <Button type="submit" className="w-full" loading={busy}>
        {mode === "sign-in" ? t("public.auth.signIn") : t("public.auth.create")}
      </Button>
      {mode === "sign-up" && (
        <p className="text-center text-xs text-muted-foreground">
          {t("public.auth.termsLead")}{" "}
          <Link href="/terms" className={linkClass}>
            {t("public.auth.terms")}
          </Link>{" "}
          {t("public.auth.and")}
          {/* The Arabic «و» is written joined to the word after it. */}
          {locale === "en" ? " " : ""}
          <Link href="/privacy" className={linkClass}>
            {t("public.auth.privacy")}
          </Link>
          .
        </p>
      )}
      <p className="text-center text-sm text-muted-foreground">
        {mode === "sign-in" ? (
          options.signUpEnabled ? (
            <>
              {t("public.auth.newHere")}{" "}
              <Link href={withNext("/sign-up")} className={linkClass}>
                {t("public.auth.create")}
              </Link>
            </>
          ) : null
        ) : (
          <>
            {t("public.auth.already")}{" "}
            <Link href={withNext("/sign-in")} className={linkClass}>
              {t("public.auth.signIn")}
            </Link>
          </>
        )}
      </p>
      {mode === "sign-in" && (
        <p className="text-center text-xs text-muted-foreground">
          {t("public.auth.trouble")}{" "}
          <Link href="/contact" className={linkClass}>
            {t("public.auth.contactSupport")}
          </Link>
        </p>
      )}
    </form>
  );
}
