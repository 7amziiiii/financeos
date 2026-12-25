"use client";

import { type AssignableRole, assignableRolesFor, canManageMember, INVITATION_TTL_DAYS } from "@financeos/core";
import { Check, Copy, Link2, MailPlus, MoreHorizontal, RotateCw, UserMinus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { SettingsCard } from "@/components/settings/settings-page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clientApi, errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { initials, timeAgo } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import {
  expiresIn,
  type InvitationIssued,
  isPlanLimit,
  PlanLimitNotice,
  ROLE_DESCRIPTION_KEYS,
  ROLE_LABEL_KEYS,
  type TeamInvitation,
  type TeamMember,
  type Translate,
  toastTeamError,
} from "./shared";

async function copy(text: string, t: Translate, label?: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(label ?? t("appUi.teams.toast.linkCopied"));
  } catch {
    toast.error(t("appUi.teams.toast.copyFailed"));
  }
}

/**
 * The people in this workspace: invite by email (owners may add admins,
 * admins add members and viewers), open invitations, and each member's role.
 */
export function TeamMembers({ members, invitations }: { members: TeamMember[]; invitations: TeamInvitation[] | null }) {
  const { t } = useLocale();
  const { workspace, canManage } = useApp();
  const [issued, setIssued] = useState<(InvitationIssued & { resent?: boolean }) | null>(null);

  return (
    <SettingsCard title={t("appUi.teams.members.title")} description={t("appUi.teams.members.description")}>
      {canManage && <InviteForm onIssued={setIssued} />}
      {issued && <IssuedLink issued={issued} onDismiss={() => setIssued(null)} />}

      <ul className="divide-y divide-border">
        {members.map((member) => (
          <MemberRow key={member.id} member={member} />
        ))}
      </ul>

      {canManage && invitations && (
        <div className="space-y-2 border-t border-border pt-3">
          <h3 className="text-xs font-medium text-muted-foreground">
            {t("appUi.teams.members.pendingTitle")}
            {invitations.length ? ` · ${invitations.length}` : ""}
          </h3>
          {invitations.length ? (
            <ul className="divide-y divide-border">
              {invitations.map((invitation) => (
                <InvitationRow key={invitation.id} invitation={invitation} onIssued={setIssued} />
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              {t("appUi.teams.members.pendingEmpty", { workspace: workspace.name })}
            </p>
          )}
        </div>
      )}
    </SettingsCard>
  );
}

function InviteForm({ onIssued }: { onIssued: (issued: InvitationIssued) => void }) {
  const { t } = useLocale();
  const { workspace } = useApp();
  const router = useRouter();
  const id = useId();
  const roles = assignableRolesFor(workspace.role);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AssignableRole>("member");
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setLimit(null);
    try {
      const issued = await clientApi<InvitationIssued>("/workspaces/current/invitations", { method: "POST", body: { email: email.trim(), role } });
      onIssued(issued);
      toast.success(
        t(issued.emailSent ? "appUi.teams.members.sentToast" : "appUi.teams.members.readyToast", { email: issued.invitation.email }),
      );
      setEmail("");
      router.refresh();
    } catch (error) {
      if (isPlanLimit(error)) setLimit(error.message);
      else toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1 space-y-1">
          <Label htmlFor={`${id}-email`}>{t("appUi.teams.members.inviteLabel")}</Label>
          <Input
            id={`${id}-email`}
            type="email"
            dir="ltr"
            required
            autoComplete="off"
            placeholder="accountant@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Select value={role} onValueChange={(v) => typeof v === "string" && setRole(v as AssignableRole)}>
          <SelectTrigger className="w-32" aria-label={t("appUi.teams.members.roleAria")}>
            <SelectValue>{t(ROLE_LABEL_KEYS[role])}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {roles.map((option) => (
              <SelectItem key={option} value={option}>
                {t(ROLE_LABEL_KEYS[option])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" size="sm" loading={busy} disabled={!email.includes("@")}>
          <MailPlus className="size-3.5" /> {t("appUi.teams.members.sendInvite")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("appUi.teams.members.roleHint", {
          role: t(ROLE_LABEL_KEYS[role]),
          description: t(ROLE_DESCRIPTION_KEYS[role]),
          days: INVITATION_TTL_DAYS,
        })}
        {workspace.role === "admin" ? t("appUi.teams.members.adminNote") : ""}
      </p>
      {limit && <PlanLimitNotice message={limit} />}
    </form>
  );
}

/** The link of an invitation just sent: shown once, since only its fingerprint is stored. */
function IssuedLink({ issued, onDismiss }: { issued: InvitationIssued & { resent?: boolean }; onDismiss: () => void }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);
  return (
    <Alert variant={issued.emailSent ? "success" : "info"}>
      <Link2 />
      <AlertTitle>
        {t(issued.emailSent ? "appUi.teams.members.issuedEmailedTitle" : "appUi.teams.members.issuedReadyTitle", { email: issued.invitation.email })}
      </AlertTitle>
      <AlertDescription>
        <span>{t(issued.emailSent ? "appUi.teams.members.issuedEmailedBody" : "appUi.teams.members.issuedManualBody")}</span>
        <div className="flex items-center gap-2">
          <Input
            readOnly
            dir="ltr"
            value={issued.link}
            className="font-mono text-xs"
            onFocus={(e) => e.currentTarget.select()}
            aria-label={t("appUi.teams.members.linkLabel")}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void copy(issued.link, t);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {t("appUi.teams.members.copy")}
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label={t("appUi.teams.members.dismiss")} onClick={onDismiss}>
            <X className="size-3.5" />
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

function MemberRow({ member }: { member: TeamMember }) {
  const { t, locale } = useLocale();
  const { me, workspace, canManage } = useApp();
  const router = useRouter();
  const [role, setRole] = useState(member.role);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const isMe = member.userId === me.user.id;
  const manageable = !isMe && canManageMember(workspace.role, member.role);
  const options = assignableRolesFor(workspace.role);

  const changeRole = async (next: AssignableRole) => {
    const previous = role;
    setRole(next);
    setSaving(true);
    try {
      await clientApi(`/workspaces/current/members/${member.id}`, { method: "PATCH", body: { role: next } });
      toast.success(t("appUi.teams.members.roleChanged", { name: member.name, role: t(ROLE_LABEL_KEYS[next]) }));
      router.refresh();
    } catch (error) {
      setRole(previous);
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setRemoving(true);
    try {
      await clientApi(`/workspaces/current/members/${member.id}`, { method: "DELETE" });
      toast.success(t("appUi.teams.members.removedToast", { name: member.name, workspace: workspace.name }));
      setConfirmRemove(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <li className="flex items-center gap-3 py-2.5">
      <span
        aria-hidden
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold",
          member.role === "owner" ? "bg-sky-500/10 text-sky-600 dark:text-sky-400" : "bg-muted text-muted-foreground",
        )}
      >
        {initials(member.name) || "?"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {member.name}
          {isMe && <span className="font-normal text-muted-foreground">{t("appUi.teams.members.you")}</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {member.email}
          <span className="max-sm:hidden">{t("appUi.teams.members.joined", { time: timeAgo(member.joinedAt, locale) })}</span>
          {canManage && !member.emailVerified && <span className="text-amber-600 dark:text-amber-400">{t("appUi.teams.members.notVerified")}</span>}
        </p>
      </div>
      {manageable ? (
        <Select value={role} onValueChange={(v) => typeof v === "string" && v !== role && void changeRole(v as AssignableRole)} disabled={saving}>
          <SelectTrigger size="sm" className="w-28" aria-label={t("appUi.teams.members.roleOf", { name: member.name })}>
            <SelectValue>{t(ROLE_LABEL_KEYS[role])}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {t(ROLE_LABEL_KEYS[option])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Badge variant={member.role === "owner" ? "info" : "outline"} title={t(ROLE_DESCRIPTION_KEYS[member.role])}>
          {t(ROLE_LABEL_KEYS[member.role])}
        </Badge>
      )}
      {manageable ? (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t("appUi.teams.members.removeAria", { name: member.name })}
          title={t("appUi.teams.members.removeTitle")}
          onClick={() => setConfirmRemove(true)}
        >
          <UserMinus className="size-3.5" />
        </Button>
      ) : (
        canManage && <span className="size-8 shrink-0 sm:size-7" aria-hidden />
      )}
      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("appUi.teams.members.removeDialogTitle", { name: member.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("appUi.teams.members.removeDialogBody", { workspace: workspace.name })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" size="sm" />}>{t("appUi.teams.members.cancel")}</AlertDialogClose>
            <Button variant="destructive" size="sm" loading={removing} onClick={() => void remove()}>
              {t("appUi.teams.members.remove")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </li>
  );
}

function InvitationRow({ invitation, onIssued }: { invitation: TeamInvitation; onIssued: (issued: InvitationIssued & { resent?: boolean }) => void }) {
  const { t } = useLocale();
  const { workspace } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const mayManage = assignableRolesFor(workspace.role).includes(invitation.role);

  const resend = async (sendEmail: boolean) => {
    setBusy(true);
    try {
      const issued = await clientApi<InvitationIssued>(`/workspaces/current/invitations/${invitation.id}/resend`, { method: "POST", body: { sendEmail } });
      onIssued({ ...issued, resent: true });
      if (sendEmail) {
        toast.success(
          issued.emailSent
            ? t("appUi.teams.members.resentToast", { email: invitation.email })
            : t("appUi.teams.members.newLinkManual"),
        );
      } else await copy(issued.link, t, t("appUi.teams.members.newLinkCopied"));
      router.refresh();
    } catch (error) {
      toastTeamError(error, (href) => router.push(href), t);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await clientApi(`/workspaces/current/invitations/${invitation.id}`, { method: "DELETE" });
      toast.success(t("appUi.teams.members.withdrawnToast", { email: invitation.email }));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex items-center gap-3 py-2.5">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground">
        <MailPlus className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p dir="ltr" className="truncate text-sm font-medium text-start">
          {invitation.email}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {invitation.expired ? (
            <span className="text-amber-600 dark:text-amber-400">{t("appUi.teams.members.expiredNote")}</span>
          ) : (
            t("appUi.teams.members.expiresOn", { when: expiresIn(invitation.expiresAt, t) })
          )}
          {invitation.invitedBy && <span className="max-sm:hidden">{t("appUi.teams.members.invitedBy", { name: invitation.invitedBy.name })}</span>}
        </p>
      </div>
      {invitation.expired && <Badge variant="warning">{t("appUi.teams.members.expiredBadge")}</Badge>}
      <Badge variant="outline">{t(ROLE_LABEL_KEYS[invitation.role])}</Badge>
      {mayManage ? (
        <Menu>
          <MenuTrigger
            render={<Button size="icon-sm" variant="ghost" aria-label={t("appUi.teams.members.actionsFor", { email: invitation.email })} loading={busy} />}
          >
            <MoreHorizontal className="size-4" />
          </MenuTrigger>
          <MenuPopup align="end">
            <MenuItem onClick={() => void resend(true)}>
              <RotateCw /> {t("appUi.teams.members.resendEmail")}
            </MenuItem>
            <MenuItem onClick={() => void resend(false)}>
              <Copy /> {t("appUi.teams.members.copyNewLink")}
            </MenuItem>
            <MenuSeparator />
            <MenuItem variant="destructive" onClick={() => void revoke()}>
              <X /> {t("appUi.teams.members.withdraw")}
            </MenuItem>
          </MenuPopup>
        </Menu>
      ) : (
        <span className="size-8 shrink-0 sm:size-7" aria-hidden />
      )}
    </li>
  );
}
