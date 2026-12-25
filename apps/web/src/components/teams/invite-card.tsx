"use client";

import { Briefcase, Clock, MailWarning, ShieldAlert, User, UserX } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { clientApi } from "@/lib/api/client";
import { ApiError } from "@/lib/api/shared";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { expiresIn, type InvitationLookup, ROLE_DESCRIPTION_KEYS, ROLE_LABEL_KEYS } from "./shared";

const invitePath = (token: string) => `/invite?token=${encodeURIComponent(token)}`;
const withNext = (path: string, token: string) => `${path}?next=${encodeURIComponent(invitePath(token))}`;

/** Into the app, with a full load so the workspace the API just made active is the one that opens. */
function openApp() {
  window.location.assign("/");
}

/** The invitation page: who invited you where, and the one thing to do next. */
export function InviteCard({ token, invitation }: { token: string; invitation: InvitationLookup }) {
  const { t } = useLocale();
  const { viewer } = invitation;

  if (invitation.status === "revoked") {
    return (
      <InviteProblem
        icon={UserX}
        title={t("appUi.teams.invite.withdrawnTitle")}
        description={t("appUi.teams.invite.withdrawnBody", { inviter: invitation.inviterName, workspace: invitation.workspaceName })}
        signedIn={Boolean(viewer)}
      />
    );
  }
  if (invitation.status === "accepted") {
    return viewer?.alreadyMember ? (
      <InviteProblem
        icon={Briefcase}
        tone="good"
        title={t("appUi.teams.invite.joinedTitle", { workspace: invitation.workspaceName })}
        description={t("appUi.teams.invite.acceptedBody")}
        action={<OpenWorkspaceButton workspaceId={viewer.workspaceId} />}
        signedIn
      />
    ) : (
      <InviteProblem
        icon={UserX}
        title={t("appUi.teams.invite.usedTitle")}
        description={t("appUi.teams.invite.usedBody", { inviter: invitation.inviterName, workspace: invitation.workspaceName })}
        signedIn={Boolean(viewer)}
      />
    );
  }
  if (invitation.expired) {
    return (
      <InviteProblem
        icon={Clock}
        title={t("appUi.teams.invite.expiredTitle")}
        description={t("appUi.teams.invite.expiredBody", { inviter: invitation.inviterName, workspace: invitation.workspaceName })}
        signedIn={Boolean(viewer)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <InviteHeader invitation={invitation} />
      {!viewer ? (
        <SignedOut token={token} invitation={invitation} />
      ) : viewer.alreadyMember && !viewer.matches ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("appUi.teams.invite.alreadyMember", { workspace: invitation.workspaceName })}</p>
          <OpenWorkspaceButton workspaceId={viewer.workspaceId} />
        </div>
      ) : !viewer.matches ? (
        <WrongAccount token={token} invitation={invitation} signedInAs={viewer.email} />
      ) : !viewer.emailVerified ? (
        <Unverified token={token} email={viewer.email} />
      ) : (
        <Accept token={token} invitation={invitation} />
      )}
    </div>
  );
}

function InviteHeader({ invitation }: { invitation: InvitationLookup }) {
  const { t } = useLocale();
  const Icon = invitation.workspaceKind === "business" ? Briefcase : User;
  return (
    <div className="space-y-3">
      <span className="flex size-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
        <Icon className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold leading-snug">
          {t("appUi.teams.invite.headline", { inviter: invitation.inviterName, workspace: invitation.workspaceName })}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("appUi.teams.invite.subline", {
            kind: t(invitation.workspaceKind === "business" ? "appUi.teams.invite.kindBusiness" : "appUi.teams.invite.kindPersonal"),
            email: invitation.email,
            when: expiresIn(invitation.expiresAt, t),
          })}
        </p>
      </div>
      <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
        <Badge variant="outline">{t(ROLE_LABEL_KEYS[invitation.role])}</Badge>
        <p className="text-xs text-muted-foreground">{t(ROLE_DESCRIPTION_KEYS[invitation.role])}</p>
      </div>
    </div>
  );
}

function SignedOut({ token, invitation }: { token: string; invitation: InvitationLookup }) {
  const { t } = useLocale();
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t("appUi.teams.invite.signedOutBody", { email: invitation.email })}</p>
      <div className="grid gap-2">
        <Button className="w-full" render={<Link href={withNext("/sign-in", token)} />}>
          {t("appUi.teams.invite.signInAccept")}
        </Button>
        <Button className="w-full" variant="outline" render={<Link href={withNext("/sign-up", token)} />}>
          {t("appUi.teams.invite.createAccount")}
        </Button>
      </div>
    </div>
  );
}

function WrongAccount({ token, invitation, signedInAs }: { token: string; invitation: InvitationLookup; signedInAs: string }) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const switchAccount = async () => {
    setBusy(true);
    await signOut().catch(() => undefined);
    window.location.assign(withNext("/sign-in", token));
  };
  return (
    <div className="space-y-3">
      <Alert variant="warning">
        <ShieldAlert />
        <AlertTitle>{t("appUi.teams.invite.differentEmailTitle")}</AlertTitle>
        <AlertDescription>
          <span>{t("appUi.teams.invite.differentEmailBody", { email: invitation.email, signedInAs })}</span>
        </AlertDescription>
      </Alert>
      <Button className="w-full" loading={busy} onClick={() => void switchAccount()}>
        {t("appUi.teams.invite.signInInvited")}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{t("appUi.teams.invite.sameAccountHint", { inviter: invitation.inviterName, signedInAs })}</p>
    </div>
  );
}

function Unverified({ token, email }: { token: string; email: string }) {
  const { t } = useLocale();
  return (
    <div className="space-y-3">
      <Alert variant="warning">
        <MailWarning />
        <AlertTitle>{t("appUi.teams.invite.verifyTitle")}</AlertTitle>
        <AlertDescription>
          <span>{t("appUi.teams.invite.verifyBody", { email })}</span>
        </AlertDescription>
      </Alert>
      <Button className="w-full" render={<Link href={withNext("/verify-email", token)} />}>
        {t("appUi.teams.invite.verifyMine")}
      </Button>
    </div>
  );
}

function Accept({ token, invitation }: { token: string; invitation: InvitationLookup }) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ code: string; message: string } | null>(null);

  const accept = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await clientApi("/invitations/accept", { method: "POST", body: { token } });
      toast.success(t("appUi.teams.invite.welcomeToast", { workspace: invitation.workspaceName }));
      openApp();
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiError) setProblem({ code: error.code, message: error.message });
      else setProblem({ code: "error", message: t("appUi.teams.invite.genericError") });
    }
  };

  return (
    <div className="space-y-3">
      <Button className="w-full" loading={busy} onClick={() => void accept()}>
        {t("appUi.teams.invite.acceptAndOpen", { workspace: invitation.workspaceName })}
      </Button>
      {problem && (
        <Alert variant={problem.code === "plan_limit" ? "warning" : "error"}>
          <AlertTitle>{problem.code === "plan_limit" ? t("appUi.teams.invite.fullTitle") : t("appUi.teams.invite.acceptFailedTitle")}</AlertTitle>
          <AlertDescription>
            <span>
              {problem.message}
              {problem.code === "plan_limit" && ` ${t("appUi.teams.invite.planFullHint", { inviter: invitation.inviterName })}`}
              {problem.code === "email_unverified" && (
                <>
                  {" "}
                  <Link href={withNext("/verify-email", token)} className="font-medium text-foreground underline underline-offset-4">
                    {t("appUi.teams.invite.verifyEmailLink")}
                  </Link>
                </>
              )}
            </span>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function OpenWorkspaceButton({ workspaceId }: { workspaceId: string | null }) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      if (workspaceId) await clientApi("/me/active-workspace", { method: "POST", body: { workspaceId } });
    } catch {
      // Opening the app anyway lands in whichever workspace is active.
    }
    openApp();
  };
  return (
    <Button className="w-full" loading={busy} onClick={() => void open()}>
      {t("appUi.teams.invite.openWorkspace")}
    </Button>
  );
}

/** No invitation behind the link: mistyped, cut off, or replaced by a newer one. */
export function InviteNotFound({ reason, signedIn }: { reason: "invalid" | "rate_limited"; signedIn: boolean }) {
  const { t } = useLocale();
  return reason === "rate_limited" ? (
    <InviteProblem icon={Clock} title={t("appUi.teams.invite.rateLimitedTitle")} description={t("appUi.teams.invite.rateLimitedBody")} signedIn={signedIn} />
  ) : (
    <InviteProblem icon={UserX} title={t("appUi.teams.invite.invalidTitle")} description={t("appUi.teams.invite.invalidBody")} signedIn={signedIn} />
  );
}

/** A link that can't be used (any more), with the way forward. */
function InviteProblem({
  icon: Icon,
  title,
  description,
  action,
  signedIn,
  tone = "warn",
}: {
  icon: typeof Clock;
  title: string;
  description: ReactNode;
  action?: ReactNode;
  signedIn: boolean;
  tone?: "warn" | "good";
}) {
  const { t } = useLocale();
  return (
    <div className="space-y-4">
      <span
        className={cn(
          "flex size-10 items-center justify-center rounded-xl",
          tone === "good" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400",
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold leading-snug">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action ?? (
        <Button className="w-full" variant="outline" render={<Link href={signedIn ? "/" : "/sign-in"} />}>
          {signedIn ? t("appUi.teams.invite.goToApp") : t("appUi.teams.invite.signIn")}
        </Button>
      )}
    </div>
  );
}
