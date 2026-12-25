"use client";

import { Crown, LogOut, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clientApi, errorMessage } from "@/lib/api/client";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { isPlanLimit, PlanLimitNotice, ROLE_LABEL_KEYS, type TeamMember } from "./shared";

/** After leaving or deleting a workspace: a full reload into whichever workspace the API made active. */
function reloadIntoApp() {
  invalidateApiCache();
  window.location.assign("/");
}

/**
 * The irreversible part of workspace settings. Owners can hand the workspace
 * over or delete it; everyone else can leave. Nobody can leave or delete their
 * only workspace.
 */
export function WorkspaceDangerZone({ members }: { members: TeamMember[] }) {
  const { t } = useLocale();
  const { me, workspace } = useApp();
  const isOwner = workspace.role === "owner";
  const onlyWorkspace = me.workspaces.length <= 1;
  const [dialog, setDialog] = useState<"leave" | "transfer" | "delete" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  return (
    <section className="rounded-xl border border-destructive/30 bg-card">
      <div className="space-y-1 p-4 pb-2">
        <h2 className="text-sm font-semibold">{t("appUi.teams.danger.title")}</h2>
        <p className="text-xs text-muted-foreground">{isOwner ? t("appUi.teams.danger.ownerHint") : t("appUi.teams.danger.memberHint")}</p>
      </div>
      <div className="divide-y divide-border px-4">
        {isOwner ? (
          <>
            <DangerRow
              icon={<Crown className="size-3.5" />}
              title={t("appUi.teams.danger.transferTitle")}
              description={t("appUi.teams.danger.transferBody")}
              action={
                <Button size="sm" variant="outline" onClick={() => setDialog("transfer")}>
                  {t("appUi.teams.danger.transfer")}
                </Button>
              }
            />
            <DangerRow
              icon={<Trash2 className="size-3.5" />}
              title={t("appUi.teams.danger.deleteTitle")}
              description={onlyWorkspace ? t("appUi.teams.danger.deleteOnlyOne") : t("appUi.teams.danger.deleteBody", { workspace: workspace.name })}
              action={
                <Button size="sm" variant="destructive-outline" disabled={onlyWorkspace} onClick={() => setDialog("delete")}>
                  {t("appUi.teams.danger.delete")}
                </Button>
              }
            />
          </>
        ) : (
          <DangerRow
            icon={<LogOut className="size-3.5" />}
            title={t("appUi.teams.danger.leaveTitle")}
            description={onlyWorkspace ? t("appUi.teams.danger.leaveOnlyOne") : t("appUi.teams.danger.leaveBody", { workspace: workspace.name })}
            action={
              <Button size="sm" variant="destructive-outline" disabled={onlyWorkspace} onClick={() => setDialog("leave")}>
                {t("appUi.teams.danger.leave")}
              </Button>
            }
          />
        )}
      </div>
      <div className="h-2" />
      <LeaveDialog open={dialog === "leave"} onOpenChange={close} />
      {isOwner && <TransferDialog open={dialog === "transfer"} onOpenChange={close} members={members} />}
      {isOwner && <DeleteDialog open={dialog === "delete"} onOpenChange={close} />}
    </section>
  );
}

function DangerRow({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-600 dark:text-red-400">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function LeaveDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const { workspace } = useApp();
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    setBusy(true);
    try {
      await clientApi("/workspaces/current/leave", { method: "POST", body: {} });
      toast.success(t("appUi.teams.danger.leftToast", { workspace: workspace.name }));
      reloadIntoApp();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("appUi.teams.danger.leaveDialogTitle", { workspace: workspace.name })}</AlertDialogTitle>
          <AlertDialogDescription>{t("appUi.teams.danger.leaveDialogBody")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" size="sm" />}>{t("appUi.teams.danger.cancel")}</AlertDialogClose>
          <Button variant="destructive" size="sm" loading={busy} onClick={() => void leave()}>
            {t("appUi.teams.danger.leaveConfirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}

function TransferDialog({ open, onOpenChange, members }: { open: boolean; onOpenChange: (open: boolean) => void; members: TeamMember[] }) {
  const { t } = useLocale();
  const { me, workspace } = useApp();
  const router = useRouter();
  const others = members.filter((member) => member.userId !== me.user.id);
  const eligible = others.filter((member) => member.emailVerified);
  const unverified = others.length - eligible.length;
  const [userId, setUserId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState<string | null>(null);
  const target = eligible.find((member) => member.userId === userId);

  const transfer = async () => {
    if (!target) return;
    setBusy(true);
    setLimit(null);
    try {
      await clientApi("/workspaces/current/transfer", { method: "POST", body: { userId: target.userId } });
      toast.success(t("appUi.teams.danger.transferredToast", { name: target.name, workspace: workspace.name }));
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      if (isPlanLimit(error)) setLimit(t("appUi.teams.danger.transferLimit", { name: target.name, message: error.message }));
      else toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("appUi.teams.danger.transferTitle")}</DialogTitle>
          <DialogDescription>{t("appUi.teams.danger.transferDialogBody")}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="space-y-3">
          {eligible.length ? (
            <div className="space-y-1">
              <Label>{t("appUi.teams.danger.newOwner")}</Label>
              <Select value={userId} onValueChange={(v) => typeof v === "string" && setUserId(v)}>
                <SelectTrigger>
                  <SelectValue>{target ? `${target.name} (${target.email})` : t("appUi.teams.danger.chooseMember")}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {eligible.map((member) => (
                    <SelectItem key={member.userId} value={member.userId}>
                      {member.name} · {t(ROLE_LABEL_KEYS[member.role])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
              {others.length ? t("appUi.teams.danger.noEligible") : t("appUi.teams.danger.noOthers")}
            </p>
          )}
          {eligible.length > 0 && unverified > 0 && (
            <p className="text-xs text-muted-foreground">
              {unverified === 1 ? t("appUi.teams.danger.unverifiedOne") : t("appUi.teams.danger.unverifiedMany", { count: unverified })}
            </p>
          )}
          {limit && <PlanLimitNotice message={limit} />}
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t("appUi.teams.danger.cancel")}
          </Button>
          <Button size="sm" loading={busy} disabled={!target} onClick={() => void transfer()}>
            {t("appUi.teams.danger.transferConfirm")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function DeleteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const { workspace } = useApp();
  const id = useId();
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = confirmName.trim() === workspace.name.trim();

  const remove = async () => {
    setBusy(true);
    try {
      await clientApi("/workspaces/current", { method: "DELETE", body: { confirmName: confirmName.trim() } });
      toast.success(t("appUi.teams.danger.deletedToast", { workspace: workspace.name }));
      reloadIntoApp();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirmName("");
        onOpenChange(next);
      }}
    >
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("appUi.teams.danger.deleteDialogTitle", { workspace: workspace.name })}</AlertDialogTitle>
          <AlertDialogDescription>{t("appUi.teams.danger.deleteDialogBody")}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1 px-6 pb-4">
          <Label htmlFor={`${id}-confirm`}>
            {t("appUi.teams.danger.typePrefix")}{" "}
            <span className="font-semibold" dir="auto">
              {workspace.name}
            </span>{" "}
            {t("appUi.teams.danger.typeSuffix")}
          </Label>
          <Input id={`${id}-confirm`} autoComplete="off" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
        </div>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" size="sm" />}>{t("appUi.teams.danger.cancel")}</AlertDialogClose>
          <Button variant="destructive" size="sm" loading={busy} disabled={!matches} onClick={() => void remove()}>
            {t("appUi.teams.danger.deleteConfirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
