"use client";

import { CircleCheck, Clock, type LucideIcon, MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient, safeNext } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { AuthHeader, ResendVerification } from "../auth-form";
import { useLocale } from "@/lib/locale-context";

const TONES = {
  success: "bg-success/10 text-success-foreground",
  info: "bg-info/10 text-info-foreground",
  warning: "bg-warning/10 text-warning-foreground",
  error: "bg-destructive/10 text-destructive-foreground",
} as const;

function Frame({
  icon: Icon,
  tone,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  tone: keyof typeof TONES;
  title: string;
  description: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <span className={cn("flex size-10 items-center justify-center rounded-xl", TONES[tone])}>
        <Icon className="size-5" />
      </span>
      <AuthHeader title={title} description={description} />
      {children}
    </div>
  );
}

/** Asks for the address when we do not know it (an old or broken link). */
function ResendForAddress({ next, initial = "" }: { next: string; initial?: string }) {
  const { t } = useLocale();
  const id = useId();
  const [email, setEmail] = useState(initial);
  const valid = /^\S+@\S+\.\S+$/.test(email);
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor={`${id}-email`}>{t("public.auth.yourEmail")}</Label>
        <Input id={`${id}-email`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} />
      </div>
      {valid ? (
        <ResendVerification key={email} email={email} next={next} label={t("public.auth.newVerification")} />
      ) : (
        <Button type="button" variant="outline" className="w-full" disabled>
          {t("public.auth.newVerification")}
        </Button>
      )}
    </div>
  );
}

/**
 * Where every email link lands after Better Auth has checked it: `status`
 * says what happened, `error` that the link did not work, `next` where the
 * person was headed.
 */
export function VerifyEmailView() {
  const { t } = useLocale();
  const params = useSearchParams();
  const session = authClient.useSession();
  const sessionUser = session.data?.user as { email?: string; emailVerified?: boolean } | undefined;
  const error = params.get("error");
  const status = params.get("status");
  const email = params.get("email") ?? sessionUser?.email ?? "";
  const next = safeNext(params.get("next"));

  if (error) {
    const expired = error === "TOKEN_EXPIRED";
    return (
      <Frame
        icon={expired ? Clock : TriangleAlert}
        tone={expired ? "warning" : "error"}
        title={expired ? t("public.auth.expired") : t("public.auth.verifyDoesNotWork")}
        description={
          expired
            ? t("public.auth.verifyExpired")
            : t("public.auth.verifyInvalid")
        }
      >
        <ResendForAddress next={next} initial={email} />
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
            {t("public.auth.backSignIn")}
          </Link>
        </p>
      </Frame>
    );
  }

  if (status === "verified" || (!status && sessionUser?.emailVerified)) {
    return (
      <Frame
        icon={CircleCheck}
        tone="success"
        title={t("public.auth.verified")}
        description={t("public.auth.verifiedDescription")}
      >
        {/* A full page load, so the app renders with the new session. */}
        <Button className="w-full" render={<a href={next} />}>
          {t("public.auth.continue")}
        </Button>
      </Frame>
    );
  }

  if (status === "change-confirmed") {
    return (
      <Frame
        icon={MailCheck}
        tone="info"
        title={t("public.auth.changeEmailTitle")}
        description={t("public.auth.changeEmailDescription")}
      >
        <Button variant="outline" className="w-full" render={<a href={next === "/" ? "/settings/profile" : next} />}>
          {t("public.auth.backSettings")}
        </Button>
      </Frame>
    );
  }

  if (status === "email-changed") {
    return (
      <Frame icon={CircleCheck} tone="success" title={t("public.auth.emailChanged")} description={t("public.auth.emailChangedDescription")}>
        <Button className="w-full" render={<a href={next === "/" ? "/settings/profile" : next} />}>
          {t("public.auth.backSettings")}
        </Button>
      </Frame>
    );
  }

  if (email) {
    return (
      <Frame
        icon={MailCheck}
        tone="info"
        title={params.get("email") ? t("public.auth.checkInbox") : t("public.auth.verifyEmail")}
        description={
          params.get("email") ? (
            <>
              {t("public.auth.verifyToContinue", { email })}
            </>
          ) : (
            <>
              {t("public.auth.confirmWithLink", { email })}
            </>
          )
        }
      >
        <ResendVerification email={email} next={next} label={params.get("email") ? t("public.auth.resend") : t("public.auth.sendLink")} />
      </Frame>
    );
  }

  return (
    <Frame icon={MailCheck} tone="info" title={t("public.auth.verifyEmail")} description={t("public.auth.verifyDescription")}>
      <ResendForAddress next={next} />
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
          {t("public.auth.backSignIn")}
        </Link>
      </p>
    </Frame>
  );
}
