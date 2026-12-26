"use client";

import { KeyRound, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { codeDigits, latinDigits } from "@/components/settings/digits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient, safeNext } from "@/lib/auth-client";
import { useLocale } from "@/lib/locale-context";
import { AuthHeader, AuthNotice, authErrorMessage } from "../auth-form";

type Failure = { message: string; restart: boolean };

function failureFor(error: { code?: string; message?: string; status?: number }, mode: "totp" | "backup", t: ReturnType<typeof useLocale>["t"]): Failure {
  switch (error.code) {
    case "INVALID_CODE":
      return { message: t("public.auth.invalidCode"), restart: false };
    case "INVALID_BACKUP_CODE":
      return { message: t("public.auth.invalidBackup"), restart: false };
    case "INVALID_TWO_FACTOR_COOKIE":
      return { message: t("public.auth.invalidCookie"), restart: true };
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
      return { message: t("public.auth.tooManyCodes"), restart: true };
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return { message: t("public.auth.locked"), restart: true };
    default:
      return {
        message: authErrorMessage(error, t(mode === "totp" ? "public.auth.errorCode" : "public.auth.errorBackup"), t),
        restart: false,
      };
  }
}

/** The second step of signing in: a code from the authenticator app, or a backup code. */
export function TwoFactorForm() {
  const { t } = useLocale();
  const id = useId();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    const value = code.trim();
    const result =
      mode === "totp"
        ? await authClient.twoFactor.verifyTotp({ code: value.replace(/\s/g, ""), trustDevice })
        : await authClient.twoFactor.verifyBackupCode({ code: latinDigits(value), trustDevice });
    if (result.error) {
      setBusy(false);
      setFailure(failureFor(result.error, mode, t));
      return;
    }
    // A full page load, so the app renders with the new session.
    window.location.assign(next);
  };

  const switchMode = () => {
    setMode(mode === "totp" ? "backup" : "totp");
    setCode("");
    setFailure(null);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <span className="flex size-10 items-center justify-center rounded-xl bg-info/10 text-info-foreground">
        {mode === "totp" ? <ShieldCheck className="size-5" /> : <KeyRound className="size-5" />}
      </span>
      <AuthHeader title={t("public.auth.twoFactor")} description={mode === "totp" ? t("public.auth.totpDescription") : t("public.auth.backupDescription")} />
      <div className="space-y-1">
        <Label htmlFor={`${id}-code`}>{mode === "totp" ? t("public.auth.code") : t("public.auth.backupCode")}</Label>
        {mode === "totp" ? (
          <Input
            id={`${id}-code`}
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            required
            autoFocus
            placeholder="123 456"
            className="font-mono tracking-widest tabular-nums"
            value={code}
            onChange={(e) => setCode(codeDigits(e.target.value))}
          />
        ) : (
          <Input
            id={`${id}-code`}
            dir="ltr"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            required
            autoFocus
            className="font-mono"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={trustDevice} onCheckedChange={(checked) => setTrustDevice(checked === true)} />
        {t("public.auth.trustDevice")}
      </label>
      {failure && (
        <AuthNotice tone="error">
          <p>{failure.message}</p>
          {failure.restart && (
            <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="font-medium underline underline-offset-4">
              {t("public.auth.signInAgain")}
            </Link>
          )}
        </AuthNotice>
      )}
      <Button type="submit" className="w-full" loading={busy}>
        {t("public.auth.verify")}
      </Button>
      <div className="flex items-center justify-between gap-2 text-sm">
        <button type="button" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={switchMode}>
          {mode === "totp" ? t("public.auth.useBackup") : t("public.auth.useAuthenticator")}
        </button>
        <Link
          href={next === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(next)}`}
          className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {t("public.auth.cancel")}
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("public.auth.lostCodes")}{" "}
        <Link href="/contact" className="text-foreground underline-offset-4 hover:underline">
          {t("public.auth.contactSupport")}
        </Link>
        .
      </p>
    </form>
  );
}
