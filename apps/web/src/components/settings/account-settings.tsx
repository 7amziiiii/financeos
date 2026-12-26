"use client";

import { DEFAULT_REMINDER_OFFSETS, LOCAL_ACCOUNT_DOMAIN } from "@financeos/core";
import { Copy, Download, KeyRound, Laptop, LogOut, MailCheck, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { encode } from "uqr";
import { authErrorMessage } from "@/app/(auth)/auth-form";
import { useApp } from "@/components/app/app-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { clientApi, errorMessage } from "@/lib/api/client";
import { reloadInto } from "@/lib/api/open-workspace";
import { authClient } from "@/lib/auth-client";
import { formatDate, isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { latinDigits, parseReminderDays } from "./digits";
import { SettingsCard } from "./settings-page";

type SessionUserFlags = { emailVerified?: boolean; twoFactorEnabled?: boolean };

/** Better Auth error → a sentence for a toast. Its own messages are English only, so other languages get ours. */
function authError(
  error: { code?: string; message?: string; status?: number } | null | undefined,
  fallback: string,
  { t, locale }: Pick<ReturnType<typeof useLocale>, "t" | "locale">,
) {
  if (!error) return fallback;
  if (error.status === 429) return t("settingsDetail.tooManyAttempts");
  if (error.code === "INVALID_PASSWORD") return t("settingsDetail.incorrectPassword");
  if (error.code === "INVALID_CODE") return t("settingsDetail.incorrectCode");
  if (error.code === "SESSION_NOT_FRESH") return t("settingsDetail.signInAgain");
  if (locale !== "en") return authErrorMessage(error, fallback, t);
  return error.message || fallback;
}

function ChangeEmail({ currentEmail, verified }: { currentEmail: string; verified: boolean }) {
  const { t, locale } = useLocale();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  // A username has no inbox to approve from: the password is asked for instead.
  const username = currentEmail.toLowerCase().endsWith(`@${LOCAL_ACCOUNT_DOMAIN}`);
  const approves = verified && !username;

  const submit = async () => {
    const value = newEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(value)) return toast.error(t("settingsDetail.invalidEmail"));
    if (value === currentEmail.toLowerCase()) return toast.error(t("settingsDetail.sameEmail"));
    setBusy(true);
    const change = { newEmail: value, callbackURL: "/settings/profile", ...(username ? { currentPassword: password } : {}) };
    const result = await authClient.changeEmail(change);
    setBusy(false);
    if (result.error) return toast.error(authError(result.error, t("settingsDetail.emailChangeFailed"), { t, locale }));
    // A verified address approves the change first; any other goes straight to the new address.
    setSentTo(approves ? currentEmail : value);
    setOpen(false);
    setNewEmail("");
    setPassword("");
  };

  if (sentTo) {
    return (
      <div className="flex gap-2 rounded-lg bg-info/8 px-3 py-2 text-sm text-info-foreground">
        <MailCheck className="mt-0.5 size-4 shrink-0" />
        <p>
          {approves
            ? t("settingsDetail.emailApprovalSent", { email: isolateText(sentTo) })
            : t("settingsDetail.emailConfirmationSent", { email: isolateText(sentTo) })}{" "}
          <button type="button" className="underline underline-offset-4" onClick={() => setSentTo(null)}>
            {t("settingsDetail.done")}
          </button>
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <Button size="xs" variant="outline" onClick={() => setOpen(true)}>
        {t("settingsDetail.changeEmail")}
      </Button>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="space-y-1">
        <Label htmlFor={`${id}-new-email`}>{t("settingsDetail.newEmail")}</Label>
        <Input id={`${id}-new-email`} type="email" autoComplete="email" autoFocus value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
        <p className="text-xs text-muted-foreground">
          {username
            ? t("settingsDetail.usernameToEmailDescription")
            : approves
              ? t("settingsDetail.emailApprovalDescription", { email: isolateText(currentEmail) })
              : t("settingsDetail.emailConfirmationDescription")}
        </p>
      </div>
      {username && (
        <div className="space-y-1">
          <Label htmlFor={`${id}-email-password`}>{t("settingsDetail.currentPassword")}</Label>
          <Input id={`${id}-email-password`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t("settingsDetail.cancel")}
        </Button>
        <Button size="sm" loading={busy} disabled={!newEmail.trim() || (username && !password)} onClick={() => void submit()}>
          {t("settingsDetail.sendConfirmation")}
        </Button>
      </div>
    </div>
  );
}

function VerifyEmailNow({ email }: { email: string }) {
  const { t, locale } = useLocale();
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const send = async () => {
    setState("busy");
    const result = await authClient.sendVerificationEmail({ email, callbackURL: "/settings/profile" });
    if (result.error) {
      setState("idle");
      return toast.error(authError(result.error, t("settingsDetail.verificationSendFailed"), { t, locale }));
    }
    setState("sent");
    toast.success(t("settingsDetail.verificationSent", { email: isolateText(email) }));
  };
  return (
    <Button size="xs" variant="ghost" loading={state === "busy"} disabled={state === "sent"} onClick={() => void send()}>
      {state === "sent" ? t("settingsDetail.linkSent") : t("settingsDetail.sendVerification")}
    </Button>
  );
}

export function ProfileSettings() {
  const { t, locale } = useLocale();
  const { me } = useApp();
  const id = useId();
  const router = useRouter();
  const [name, setName] = useState(me.user.name);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [busy, setBusy] = useState<"name" | "password" | null>(null);
  const session = authClient.useSession();
  const sessionUser = session.data?.user as (SessionUserFlags & { email?: string }) | undefined;
  const email = sessionUser?.email ?? me.user.email;
  const verified = sessionUser?.emailVerified;

  const saveName = async () => {
    setBusy("name");
    const result = await authClient.updateUser({ name: name.trim() });
    setBusy(null);
    if (result.error)
      return toast.error(
        locale === "en" ? (result.error.message ?? t("settingsDetail.nameSaveFailed")) : authErrorMessage(result.error, t("settingsDetail.nameSaveFailed"), t),
      );
    toast.success(t("settingsDetail.nameUpdated"));
    router.refresh();
  };

  const changePassword = async () => {
    if (next.length < 10) return toast.error(t("settingsDetail.passwordTooShort"));
    setBusy("password");
    const result = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: signOutOthers });
    setBusy(null);
    if (result.error)
      return toast.error(
        locale === "en"
          ? (result.error.message ?? t("settingsDetail.passwordChangeFailed"))
          : authErrorMessage(result.error, t("settingsDetail.passwordChangeFailed"), t),
      );
    setCurrent("");
    setNext("");
    toast.success(signOutOthers ? t("settingsDetail.passwordChangedSignedOut") : t("settingsDetail.passwordChanged"));
  };

  return (
    <>
      <SettingsCard
        title={t("settingsDetail.yourDetails")}
        footer={
          <Button size="sm" loading={busy === "name"} disabled={!name.trim() || name === me.user.name} onClick={() => void saveName()}>
            {t("settingsDetail.save")}
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`${id}-name`}>{t("settingsDetail.name")}</Label>
            <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-email`} className="flex items-center gap-2">
              {t("settingsDetail.email")}
              {verified === true && (
                <Badge variant="success" size="sm">
                  {t("settingsDetail.verified")}
                </Badge>
              )}
              {verified === false && (
                <Badge variant="warning" size="sm">
                  {t("settingsDetail.unverified")}
                </Badge>
              )}
            </Label>
            <Input id={`${id}-email`} value={email} disabled />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ChangeEmail currentEmail={email} verified={verified === true} />
          {verified === false && <VerifyEmailNow email={email} />}
        </div>
      </SettingsCard>
      <SettingsCard
        title={t("settingsDetail.password")}
        description={t("settingsDetail.passwordDescription")}
        footer={
          <Button size="sm" loading={busy === "password"} disabled={!current || !next} onClick={() => void changePassword()}>
            {t("settingsDetail.changePassword")}
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`${id}-current`}>{t("settingsDetail.currentPassword")}</Label>
            <Input id={`${id}-current`} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-new`}>{t("settingsDetail.newPassword")}</Label>
            <Input id={`${id}-new`} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={signOutOthers} onCheckedChange={setSignOutOthers} /> {t("settingsDetail.signOutMyDevices")}
        </label>
      </SettingsCard>
    </>
  );
}

function setTheme(theme: "light" | "dark" | "system") {
  try {
    localStorage.setItem("ew-theme", theme);
  } catch {}
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function PreferencesSettings() {
  const { me } = useApp();
  const { locale, setLocale, t } = useLocale();
  const router = useRouter();
  const [theme, setThemeValue] = useState(me.preferences.theme ?? "system");
  const [numberLocale, setNumberLocale] = useState(me.preferences.numberLocale ?? "en-IN");
  const [weekStartsOn, setWeekStartsOn] = useState(String(me.preferences.weekStartsOn ?? 6));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await clientApi("/me/preferences", { method: "PATCH", body: { locale, theme, numberLocale, weekStartsOn: Number(weekStartsOn) } });
      setTheme(theme);
      toast.success(t("settingsDetail.preferencesSaved"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard
      title={t("settingsDetail.display")}
      footer={
        <Button size="sm" loading={saving} onClick={() => void save()}>
          {t("settingsDetail.save")}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label>{t("preferences.language.label")}</Label>
          <Select value={locale} onValueChange={(value) => typeof value === "string" && setLocale(value === "ar-PS" ? "ar-PS" : "en")}>
            <SelectTrigger>
              <SelectValue>{t(locale === "ar-PS" ? "common.language.arabic" : "common.language.english")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">{t("common.language.english")}</SelectItem>
              <SelectItem value="ar-PS">{t("common.language.arabic")}</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t("preferences.language.description")}</p>
        </div>
        <div className="space-y-1">
          <Label>{t("settingsDetail.theme")}</Label>
          <Select value={theme} onValueChange={(v) => typeof v === "string" && setThemeValue(v as typeof theme)}>
            <SelectTrigger>
              <SelectValue>
                {theme === "system" ? t("settingsDetail.matchDevice") : theme === "dark" ? t("settingsDetail.dark") : t("settingsDetail.light")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">{t("settingsDetail.matchDevice")}</SelectItem>
              <SelectItem value="light">{t("settingsDetail.light")}</SelectItem>
              <SelectItem value="dark">{t("settingsDetail.dark")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>{t("settingsDetail.numberFormat")}</Label>
          <Select value={numberLocale} onValueChange={(v) => typeof v === "string" && setNumberLocale(v as typeof numberLocale)}>
            <SelectTrigger>
              <SelectValue>{numberLocale === "en-IN" ? t("settingsDetail.lakhFormat") : "100,000"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en-IN">{t("settingsDetail.lakhFormat")}</SelectItem>
              <SelectItem value="en-US">100,000</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>{t("settingsDetail.weekStarts")}</Label>
          <Select value={weekStartsOn} onValueChange={(v) => typeof v === "string" && setWeekStartsOn(v)}>
            <SelectTrigger>
              <SelectValue>
                {weekStartsOn === "6" ? t("settingsDetail.saturday") : weekStartsOn === "0" ? t("settingsDetail.sunday") : t("settingsDetail.monday")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="6">{t("settingsDetail.saturday")}</SelectItem>
              <SelectItem value="0">{t("settingsDetail.sunday")}</SelectItem>
              <SelectItem value="1">{t("settingsDetail.monday")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </SettingsCard>
  );
}

export function NotificationSettings() {
  const { t } = useLocale();
  const { me, workspace, canManage } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState(me.preferences.notifications?.email ?? true);
  const [offsets, setOffsets] = useState((workspace.settings.reminderOffsets ?? DEFAULT_REMINDER_OFFSETS).join(", "));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const reminderOffsets = parseReminderDays(offsets);
    if (!reminderOffsets) return toast.error(t("settingsDetail.invalidReminderDays"));
    setSaving(true);
    try {
      await clientApi("/me/preferences", { method: "PATCH", body: { notifications: { email, inApp: true } } });
      if (canManage) {
        await clientApi("/workspaces/current", { method: "PATCH", body: { settings: { reminderOffsets } } });
      }
      toast.success(t("settingsDetail.notificationsSaved"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard
      title={t("settingsDetail.alerts")}
      description={t("settingsDetail.alertsDescription")}
      footer={
        <Button size="sm" loading={saving} onClick={() => void save()}>
          {t("settingsDetail.save")}
        </Button>
      }
    >
      <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
        <span>
          {t("settingsDetail.inAppNotifications")}
          <span className="block text-xs text-muted-foreground">{t("settingsDetail.inAppNotificationsDescription")}</span>
        </span>
        <Switch checked disabled />
      </label>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
        <span>
          {t("settingsDetail.emailNotifications")}
          <span className="block text-xs text-muted-foreground">{t("settingsDetail.emailNotificationsDescription")}</span>
        </span>
        <Switch checked={email} onCheckedChange={setEmail} />
      </label>
      <div className="space-y-1">
        <Label htmlFor="reminder-offsets">{t("settingsDetail.reminderDays", { workspace: isolateText(workspace.name) })}</Label>
        <Input id="reminder-offsets" value={offsets} onChange={(e) => setOffsets(e.target.value)} disabled={!canManage} />
        <p className="text-xs text-muted-foreground">{t("settingsDetail.reminderDescription")}</p>
      </div>
    </SettingsCard>
  );
}

/** The otpauth:// link as a QR code, drawn as SVG squares (dark on white in either theme, so any camera reads it). */
function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(value, { ecc: "M", border: 2 });
    let d = "";
    qr.data.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (dark) d += `M${x} ${y}h1v1h-1z`;
      });
    });
    return { size: qr.size, path: d };
  }, [value]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="size-44 rounded-lg border border-border bg-white" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useLocale();
  const text = t("settingsDetail.backupCodeFile", { codes: codes.join("\n") });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      toast.success(t("settingsDetail.backupCopied"));
    } catch {
      toast.error(t("settingsDetail.backupCopyFailed"));
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "financeos-backup-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-warning/8 px-3 py-2 text-sm text-warning-foreground">{t("settingsDetail.saveBackupCodes")}</div>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-border bg-muted/40 p-3 font-mono text-sm tabular-nums sm:grid-cols-3">
        {codes.map((code) => (
          <li key={code}>
            <span dir="ltr">{code}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" onClick={() => void copy()}>
          <Copy className="size-3.5" /> {t("settingsDetail.copy")}
        </Button>
        <Button size="sm" variant="outline" onClick={download}>
          <Download className="size-3.5" /> {t("settingsDetail.download")}
        </Button>
        <Button size="sm" onClick={onDone}>
          {t("settingsDetail.backupSaved")}
        </Button>
      </div>
    </div>
  );
}

type TwoFactorStep =
  | { kind: "idle" }
  | { kind: "password"; purpose: "enable" | "disable" | "codes" }
  | { kind: "setup"; totpURI: string; backupCodes: string[] }
  | { kind: "codes"; codes: string[] };

/** Two-step verification: turn on with an authenticator app, turn off, or get new backup codes. */
function TwoFactorCard({ onSessionChanged }: { onSessionChanged: () => void }) {
  const { t, locale } = useLocale();
  const id = useId();
  const session = authClient.useSession();
  const enabled = (session.data?.user as SessionUserFlags | undefined)?.twoFactorEnabled === true;
  const [step, setStep] = useState<TwoFactorStep>({ kind: "idle" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setStep({ kind: "idle" });
    setPassword("");
    setCode("");
  };

  // Turning 2FA on or off replaces this device's session: refresh what depends on it.
  const refresh = async () => {
    await session.refetch();
    onSessionChanged();
  };

  const confirmPassword = async (purpose: "enable" | "disable" | "codes") => {
    if (!password) return toast.error(t("settingsDetail.enterPassword"));
    setBusy(true);
    if (purpose === "enable") {
      const result = await authClient.twoFactor.enable({ password });
      setBusy(false);
      if (result.error || !result.data) return toast.error(authError(result.error, t("settingsDetail.twoStepStartFailed"), { t, locale }));
      const data = result.data as { totpURI?: string; backupCodes?: string[] };
      if (!data.totpURI) return toast.error(t("settingsDetail.setupKeyMissing"));
      setPassword("");
      setStep({ kind: "setup", totpURI: data.totpURI, backupCodes: data.backupCodes ?? [] });
      return;
    }
    if (purpose === "disable") {
      const result = await authClient.twoFactor.disable({ password });
      setBusy(false);
      if (result.error) return toast.error(authError(result.error, t("settingsDetail.twoStepDisableFailed"), { t, locale }));
      toast.success(t("settingsDetail.twoStepDisabled"));
      reset();
      await refresh();
      return;
    }
    const result = await authClient.twoFactor.generateBackupCodes({ password });
    setBusy(false);
    if (result.error || !result.data) return toast.error(authError(result.error, t("settingsDetail.newBackupFailed"), { t, locale }));
    setPassword("");
    setStep({ kind: "codes", codes: (result.data as { backupCodes: string[] }).backupCodes });
  };

  const verifySetup = async (setup: Extract<TwoFactorStep, { kind: "setup" }>) => {
    const value = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(value)) return toast.error(t("settingsDetail.enterAppCode"));
    setBusy(true);
    const result = await authClient.twoFactor.verifyTotp({ code: value });
    setBusy(false);
    if (result.error) return toast.error(authError(result.error, t("settingsDetail.codeCheckFailed"), { t, locale }));
    toast.success(t("settingsDetail.twoStepEnabled"));
    setCode("");
    setStep({ kind: "codes", codes: setup.backupCodes });
    await refresh();
  };

  const secret = step.kind === "setup" ? (new URL(step.totpURI).searchParams.get("secret") ?? "") : "";

  return (
    <SettingsCard title={t("settingsDetail.twoStep")} description={t("settingsDetail.twoStepDescription")}>
      {step.kind === "idle" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={
                enabled
                  ? "flex size-8 items-center justify-center rounded-lg bg-success/10 text-success-foreground"
                  : "flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground"
              }
            >
              {enabled ? <ShieldCheck className="size-4" /> : <ShieldOff className="size-4" />}
            </span>
            <div>
              <p className="text-sm font-medium">{enabled ? t("settingsDetail.on") : t("settingsDetail.off")}</p>
              <p className="text-xs text-muted-foreground">{enabled ? t("settingsDetail.twoStepOnDescription") : t("settingsDetail.twoStepOffDescription")}</p>
            </div>
          </div>
          {session.isPending ? null : enabled ? (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setStep({ kind: "password", purpose: "codes" })}>
                <KeyRound className="size-3.5" /> {t("settingsDetail.newBackupCodes")}
              </Button>
              <Button size="sm" variant="destructive-outline" onClick={() => setStep({ kind: "password", purpose: "disable" })}>
                {t("settingsDetail.turnOff")}
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={() => setStep({ kind: "password", purpose: "enable" })}>
              {t("settingsDetail.turnOn")}
            </Button>
          )}
        </div>
      )}

      {step.kind === "password" && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void confirmPassword(step.purpose);
          }}
        >
          <div className="space-y-1">
            <Label htmlFor={`${id}-password`}>{t("settingsDetail.confirmPassword")}</Label>
            <Input
              id={`${id}-password`}
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {step.purpose === "enable"
                ? t("settingsDetail.scanQrNext")
                : step.purpose === "disable"
                  ? t("settingsDetail.passwordOnly")
                  : t("settingsDetail.oldBackupInvalid")}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={reset}>
              {t("settingsDetail.cancel")}
            </Button>
            <Button type="submit" size="sm" variant={step.purpose === "disable" ? "destructive" : "default"} loading={busy}>
              {step.purpose === "enable"
                ? t("settingsDetail.continue")
                : step.purpose === "disable"
                  ? t("settingsDetail.turnOff")
                  : t("settingsDetail.createNewCodes")}
            </Button>
          </div>
        </form>
      )}

      {step.kind === "setup" && (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void verifySetup(step);
          }}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <QrCode value={step.totpURI} label={t("settingsDetail.authQr")} />
            <div className="min-w-0 flex-1 space-y-3 text-sm">
              <ol className="list-decimal space-y-1 ps-5 text-muted-foreground">
                <li>{t("settingsDetail.authAppAdd")}</li>
                <li>{t("settingsDetail.authAppScan")}</li>
                <li>{t("settingsDetail.authAppCode")}</li>
              </ol>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">{t("settingsDetail.setupKey")}</p>
                <p dir="ltr" className="break-all rounded-md bg-muted/60 px-2 py-1 font-mono text-xs">
                  {secret.match(/.{1,4}/g)?.join(" ")}
                </p>
                <a href={step.totpURI} className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                  {t("settingsDetail.openAuthApp")}
                </a>
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-code`}>{t("settingsDetail.appCode")}</Label>
            <Input
              id={`${id}-code`}
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              placeholder="123 456"
              className="max-w-40 font-mono tracking-widest tabular-nums"
              value={code}
              onChange={(e) => setCode(latinDigits(e.target.value).replace(/[^\d ]/g, ""))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={reset}>
              {t("settingsDetail.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={busy}>
              {t("settingsDetail.verifyAndEnable")}
            </Button>
          </div>
        </form>
      )}

      {step.kind === "codes" && <BackupCodes codes={step.codes} onDone={reset} />}
    </SettingsCard>
  );
}

type SessionRow = { id: string; token: string; userAgent?: string | null; ipAddress?: string | null; createdAt: string | Date; expiresAt: string | Date };

export function SecuritySettings() {
  const { locale, t } = useLocale();
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [currentToken, setCurrentToken] = useState<string | null>(null);

  const load = async () => {
    const [list, current] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
    setSessions((list.data as SessionRow[] | null) ?? []);
    setCurrentToken(current.data?.session.token ?? null);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: load once on mount
  useEffect(() => {
    void load();
  }, []);

  const revoke = async (token: string) => {
    const result = await authClient.revokeSession({ token });
    if (result.error)
      return toast.error(
        locale === "en" ? (result.error.message ?? t("settingsDetail.signOutFailed")) : authErrorMessage(result.error, t("settingsDetail.signOutFailed"), t),
      );
    toast.success(t("settingsDetail.signedOut"));
    void load();
  };

  const revokeOthers = async () => {
    const result = await authClient.revokeOtherSessions();
    if (result.error)
      return toast.error(
        locale === "en"
          ? (result.error.message ?? t("settingsDetail.signOutOthersFailed"))
          : authErrorMessage(result.error, t("settingsDetail.signOutOthersFailed"), t),
      );
    toast.success(t("settingsDetail.otherDevicesSignedOut"));
    void load();
  };

  return (
    <>
      <TwoFactorCard onSessionChanged={() => void load()} />
      <SettingsCard
        title={t("settingsDetail.signedInDevices")}
        description={t("settingsDetail.signedInDevicesDescription")}
        footer={
          <>
            <Button size="sm" variant="outline" onClick={() => void revokeOthers()}>
              {t("settingsDetail.signOutOthers")}
            </Button>
            <Button
              size="sm"
              variant="destructive-outline"
              onClick={async () => {
                await authClient.signOut();
                reloadInto("/sign-in");
              }}
            >
              <LogOut className="size-3.5" /> {t("settingsDetail.signOutHere")}
            </Button>
          </>
        }
      >
        {sessions === null ? (
          <p className="text-sm text-muted-foreground">{t("settingsDetail.loading")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {sessions.map((session) => {
              const mobile = /mobile|android|iphone/i.test(session.userAgent ?? "");
              const current = session.token === currentToken;
              return (
                <li key={session.id} className="flex items-center gap-3 py-2">
                  {mobile ? <Smartphone className="size-4 text-muted-foreground" /> : <Laptop className="size-4 text-muted-foreground" />}
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="truncate text-sm">
                      {(session.userAgent ?? t("settingsDetail.unknownDevice")).replace(/\(.*?\)/g, "").slice(0, 80)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("settingsDetail.sessionDetails", {
                        ip: session.ipAddress ? isolateText(session.ipAddress) : t("settingsDetail.unknownIp"),
                        date: formatDate(new Date(session.createdAt), locale, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        }),
                      })}
                      {current && <> · {t("settingsDetail.currentDevice")}</>}
                    </p>
                  </div>
                  {!current && (
                    <Button size="xs" variant="ghost" onClick={() => void revoke(session.token)}>
                      {t("settingsDetail.signOut")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SettingsCard>
      <SettingsCard title={t("settingsDetail.dataProtection")}>
        <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
          <li>{t("settingsDetail.membershipChecks")}</li>
          <li>{t("settingsDetail.encryptedCredentials")}</li>
          <li>{t("settingsDetail.receiptsAccess")}</li>
          <li>{t("settingsDetail.auditEveryChange")}</li>
        </ul>
      </SettingsCard>
    </>
  );
}
