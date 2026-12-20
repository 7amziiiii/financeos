"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { AuthHeader, AuthNotice, authErrorMessage } from "../auth-form";
import { useLocale } from "@/lib/locale-context";

export function ForgotPasswordForm() {
  const { t } = useLocale();
  const id = useId();
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setBusy(false);
    if (result.error) return setError(authErrorMessage(result.error, t("public.auth.errorEmail"), t));
    setSentTo(email);
  };

  if (sentTo) {
    return (
      <div className="space-y-4">
        <span className="flex size-10 items-center justify-center rounded-xl bg-info/10 text-info-foreground">
          <MailCheck className="size-5" />
        </span>
        <AuthHeader
          title={t("public.auth.checkInbox")}
          description={
            <>
              {t("public.auth.sentReset", { email: sentTo })}
            </>
          }
        />
        <p className="text-xs text-muted-foreground">{t("public.auth.spamHint")}</p>
        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            onClick={() => {
              setSentTo(null);
            }}
          >
            {t("public.auth.tryAnother")}
          </button>
          <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
            {t("public.auth.backSignIn")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <AuthHeader title={t("public.auth.forgotTitle")} description={t("public.auth.forgotDescription")} />
      <div className="space-y-1">
        <Label htmlFor={`${id}-email`}>{t("public.auth.email")}</Label>
        <Input id={`${id}-email`} type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      <Button type="submit" className="w-full" loading={busy}>
        {t("public.auth.sendReset")}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t("public.auth.remembered")}{" "}
        <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
          {t("public.auth.signIn")}
        </Link>
      </p>
    </form>
  );
}
