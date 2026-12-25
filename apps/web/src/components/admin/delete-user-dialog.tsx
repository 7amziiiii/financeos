"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { clientApi, errorMessage } from "@/lib/api/client";
import { formatNumber } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";

type DeletionCheck = {
  email: string;
  canDelete: boolean;
  blocking: Array<{ id: string; name: string; otherMembers: number }>;
  deletes: Array<{ id: string; name: string; transactions: number }>;
  leaves: Array<{ id: string; name: string }>;
};

/**
 * Admin → Users → Delete: shows what goes with the person (workspaces they own
 * alone, with every record and file) and what blocks it (workspaces shared
 * with others), then deletes after the admin types their email.
 */
export function DeleteUserDialog({ user, onOpenChange }: { user: { id: string; email: string } | null; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const [check, setCheck] = useState<DeletionCheck | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCheck(null);
    setConfirm("");
    if (!user) return;
    // A slow answer about one person must not show (or enable deletion) under another.
    let current = true;
    clientApi<DeletionCheck>(`/admin/users/${encodeURIComponent(user.id)}/deletion-check`)
      .then((result) => current && setCheck(result))
      .catch((error) => current && toast.error(errorMessage(error)));
    return () => {
      current = false;
    };
  }, [user]);

  const remove = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await clientApi(`/admin/users/${encodeURIComponent(user.id)}`, { method: "DELETE" });
      toast.success(t("adminUi.deleteUser.deleted", { email: user.email }));
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog open={user !== null} onOpenChange={onOpenChange}>
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("adminUi.deleteUser.title", { email: user?.email ?? "" })}</AlertDialogTitle>
          <AlertDialogDescription>
            {!check ? t("adminUi.deleteUser.checking") : !check.canDelete ? t("adminUi.deleteUser.blocked") : t("adminUi.deleteUser.deletable")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {check && (
          <div className="space-y-2 px-6 text-sm">
            {check.blocking.length > 0 && (
              <p className="rounded-lg bg-destructive/8 px-3 py-2 text-destructive-foreground">
                {t("adminUi.deleteUser.shared", {
                  list: check.blocking.map((w) => t("adminUi.deleteUser.sharedItem", { name: w.name, count: n(w.otherMembers) })).join(", "),
                })}
              </p>
            )}
            {check.canDelete && check.deletes.length > 0 && (
              <p>
                {t("adminUi.deleteUser.deletedWith")}{" "}
                <span className="font-medium">
                  {check.deletes.map((w) => t("adminUi.deleteUser.deletedItem", { name: w.name, count: n(w.transactions) })).join(", ")}
                </span>
              </p>
            )}
            {check.canDelete && check.leaves.length > 0 && (
              <p className="text-muted-foreground">{t("adminUi.deleteUser.removedFrom", { list: check.leaves.map((w) => w.name).join(", ") })}</p>
            )}
            {check.canDelete && (
              <Input
                dir="ltr"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder={t("adminUi.deleteUser.confirmPlaceholder", { email: check.email })}
                aria-label={t("adminUi.deleteUser.confirmLabel")}
              />
            )}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />}>{t("adminUi.common.cancel")}</AlertDialogClose>
          <Button
            variant="destructive"
            onClick={remove}
            loading={busy}
            disabled={!check?.canDelete || confirm.trim().toLowerCase() !== check.email.toLowerCase()}
          >
            {t("adminUi.deleteUser.deleteUser")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
