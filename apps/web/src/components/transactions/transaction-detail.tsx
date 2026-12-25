"use client";

import { latinDigitsLocale, monthKey } from "@financeos/core";
import { AlertTriangle, Check, FileText, Loader2, Paperclip, Pencil, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { ConfidenceMeter, Facts, StatusBadge } from "@/components/app/blocks";
import { TransactionFormDialog } from "@/components/app/transaction-form";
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
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { clientApi, errorMessage } from "@/lib/api/client";
import { ATTACHMENT_ACCEPT, attachmentProblem, deleteFile, fileUrl, uploadFile } from "@/lib/api/files";
import type { TransactionDetail } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatBytes, formatDay } from "@/lib/format";
import { formatMonth } from "@/lib/format-client";
import { isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { transferLabel } from "./labels";

export function TransactionDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { me, money, canWrite, dateLocale } = useApp();
  const { t, locale } = useLocale();
  const router = useRouter();
  const [detail, setDetail] = useState<TransactionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async (transactionId: string) => {
    setError(null);
    try {
      setDetail(await clientApi<TransactionDetail>(`/transactions/${transactionId}`));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: reload only when the open transaction changes
  useEffect(() => {
    setDetail(null);
    if (id) void load(id);
  }, [id]);

  const confirm = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await clientApi(`/transactions/${detail.id}/confirm`, { method: "POST", body: {} });
      toast.success(t("money.transactions.detail.confirmed"));
      await load(detail.id);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await clientApi(`/transactions/${detail.id}`, { method: "DELETE", body: { reason: "Deleted by user" } });
      toast.success(t("money.transactions.detail.deletedToast"));
      setConfirmDelete(false);
      onClose();
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const incoming = detail && detail.type !== "transfer" && detail.direction === "in";
  const fields = detail?.aiConfidence?.fields ?? {};

  return (
    <>
      <Dialog open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
        <DialogPopup className="w-full max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {detail
                ? (detail.counterpartyName ?? detail.merchant ?? t(`money.transactions.typeLabels.${detail.type}` as never))
                : t("money.transactions.detail.title")}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-5">
            {error && <p className="text-sm text-destructive-foreground">{error}</p>}
            {!detail && !error && (
              <div className="space-y-3">
                <Skeleton className="h-8 w-40" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            )}
            {detail && (
              <>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className={cn("text-3xl font-semibold tabular-nums", incoming && "text-money-in")}>
                      {detail.type === "transfer"
                        ? money(detail.amount, detail.currency)
                        : money(incoming ? detail.amount : -detail.amount, detail.currency, { signed: Boolean(incoming) })}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{t(`money.transactions.typeLabels.${detail.type}` as never)}</span>
                      <span>·</span>
                      {detail.type === "income" ? (
                        <span>
                          {t("money.transactions.detail.profitMonth", {
                            month: formatMonth(monthKey(detail.date), dateLocale),
                            date: new Date(detail.createdAt).toLocaleString(latinDigitsLocale(dateLocale), {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            }),
                          })}
                        </span>
                      ) : (
                        <span>{formatDay(detail.date, "long", dateLocale)}</span>
                      )}
                      <StatusBadge status={detail.status} label={t(`money.transactions.statuses.${detail.status}` as never)} />
                    </div>
                  </div>
                  {detail.aiConfidence && <ConfidenceMeter value={detail.aiConfidence.overall} />}
                </div>

                {detail.reviewReason && detail.status !== "posted" && (
                  <p className="flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    {detail.reviewReason}
                  </p>
                )}

                {detail.possibleDuplicates.length > 0 && (
                  <div className="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="size-4" /> {t("money.transactions.detail.possibleDuplicate")}
                    </p>
                    {detail.possibleDuplicates.map((match) => (
                      <p key={match.id} className="text-xs text-muted-foreground">
                        {formatDay(match.transaction.date, "medium", dateLocale)} · {money(match.transaction.amount, match.transaction.currency)} ·{" "}
                        {match.transaction.merchant ?? match.transaction.description ?? "—"} — {match.reasons.join(locale === "ar-PS" ? "\u060C " : ", ")} (
                        {Math.round(match.score * 100)}%)
                      </p>
                    ))}
                  </div>
                )}

                <Facts
                  items={[
                    detail.type === "transfer"
                      ? { label: t("money.transactions.detail.fromTo"), value: transferLabel(detail.accountName ?? "—", detail.toAccountName ?? "—", locale) }
                      : { label: t("money.transactions.detail.account"), value: detail.accountName ?? "—" },
                    detail.type !== "transfer" && {
                      label: t("money.transactions.detail.category"),
                      value: (
                        <span className="inline-flex items-center gap-2">
                          {detail.categoryName ?? t("money.transactions.detail.uncategorized")}
                          {fields.category !== undefined && <ConfidenceMeter value={fields.category} />}
                        </span>
                      ),
                    },
                    detail.projectName ? { label: t("money.transactions.detail.project"), value: detail.projectName } : false,
                    detail.merchant ? { label: t("money.transactions.detail.merchant"), value: detail.merchant } : false,
                    detail.reference
                      ? { label: t("money.transactions.detail.reference"), value: <span className="font-mono text-xs">{detail.reference}</span> }
                      : false,
                    { label: t("money.transactions.detail.source"), value: t(`money.transactions.sources.${detail.source}` as never) },
                    detail.description ? { label: t("money.transactions.detail.description"), value: detail.description } : false,
                  ]}
                />

                {(detail.currency !== detail.baseCurrency || (detail.accountAmount !== null && detail.accountAmount !== detail.amount)) && (
                  <div className="rounded-lg border border-border p-3 text-sm">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">{t("money.transactions.detail.currency")}</p>
                    <Facts
                      items={[
                        { label: t("money.transactions.detail.original"), value: money(detail.amount, detail.currency) },
                        detail.accountAmount !== null && detail.accountCurrency
                          ? { label: t("money.transactions.detail.chargedToAccount"), value: money(detail.accountAmount, detail.accountCurrency) }
                          : false,
                        detail.baseAmount !== null
                          ? { label: t("money.transactions.detail.inBaseCurrency"), value: money(detail.baseAmount, detail.baseCurrency ?? undefined) }
                          : false,
                        detail.fxRate
                          ? {
                              label: t("money.transactions.detail.rateUsed"),
                              value: isolateText(
                                `1 ${detail.currency} = ${Number(detail.fxRate).toLocaleString("en", { maximumFractionDigits: 4 })} ${detail.baseCurrency}`,
                              ),
                            }
                          : false,
                      ]}
                    />
                  </div>
                )}

                {detail.notes && <p className="whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-sm">{detail.notes}</p>}

                {detail.commitment && (
                  <p className="text-sm">
                    {t("money.transactions.detail.pays", { name: detail.commitment.name, date: formatDay(detail.commitment.dueDate, "medium", dateLocale) })}{" "}
                    <Link href={`/commitments?focus=${detail.commitment.commitmentId}`} className="text-muted-foreground underline-offset-4 hover:underline">
                      {t("money.transactions.detail.viewCommitment")}
                    </Link>
                  </p>
                )}

                <DetailAttachments
                  transactionId={detail.id}
                  attachments={detail.attachments}
                  canEdit={canWrite && detail.status !== "void"}
                  onChanged={() => {
                    void load(detail.id);
                    router.refresh();
                  }}
                />

                {detail.entries.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">{t("money.transactions.detail.ledgerEntries")}</p>
                    <div className="overflow-hidden rounded-lg border border-border">
                      <table className="w-full text-xs">
                        <tbody className="divide-y divide-border">
                          {detail.entries.map((entry) => (
                            <tr key={entry.id} className="[&>td]:px-3 [&>td]:py-1.5">
                              <td>{entry.accountName}</td>
                              <td className={cn("text-end tabular-nums", entry.amount > 0 && "text-money-in")}>
                                {money(entry.amount, entry.currency, { signed: true })}
                              </td>
                              <td className="text-end text-muted-foreground tabular-nums">
                                {money(entry.baseAmount, detail.baseCurrency ?? undefined, { signed: true })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">{t("money.transactions.detail.history")}</p>
                  <ol className="relative space-y-2 border-s border-border ps-4">
                    {detail.history.map((event) => (
                      <li key={event.id} className="text-xs">
                        <span className="absolute -start-1 mt-1 size-2 rounded-full bg-border" />
                        <span className="font-medium">
                          {event.action === "transaction.created"
                            ? t("money.transactions.detail.created")
                            : event.action === "transaction.imported"
                              ? t("money.transactions.detail.imported")
                              : event.action === "transaction.updated"
                                ? t("money.transactions.detail.edited")
                                : event.action === "transaction.amount_changed"
                                  ? t("money.transactions.detail.amountChanged")
                                  : event.action === "transaction.confirmed"
                                    ? t("money.transactions.detail.confirmed")
                                    : event.action === "transaction.deleted"
                                      ? t("money.transactions.detail.deleted")
                                      : event.action.split(".").pop()}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          ·{" "}
                          {event.actorType === "user" && event.actorId === me.user.id
                            ? t("money.transactions.detail.you")
                            : t(`settingsDetail.actors.${event.actorType}` as never)}{" "}
                          ·{" "}
                          {new Date(event.createdAt).toLocaleString(latinDigitsLocale(dateLocale), {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </>
            )}
          </DialogPanel>
          {detail && canWrite && detail.status !== "void" && (
            <DialogFooter className="justify-between">
              <Button variant="destructive-outline" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-3.5" /> {t("money.transactions.detail.delete")}
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" /> {t("money.transactions.detail.edit")}
                </Button>
                {detail.status !== "posted" && (
                  <Button size="sm" loading={busy} onClick={() => void confirm()}>
                    <Check className="size-3.5" /> {t("money.transactions.detail.confirm")}
                  </Button>
                )}
              </div>
            </DialogFooter>
          )}
        </DialogPopup>
      </Dialog>

      <TransactionFormDialog
        open={editing}
        onOpenChange={setEditing}
        transaction={detail}
        attachments={detail?.attachments}
        onSaved={() => {
          if (detail) void load(detail.id);
        }}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("money.transactions.detail.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("money.transactions.detail.deleteHelp")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" size="sm" />}>{t("money.transactions.detail.keep")}</AlertDialogClose>
            <Button variant="destructive" size="sm" loading={busy} onClick={() => void remove()}>
              {t("money.transactions.detail.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  );
}

/**
 * The invoices and receipts behind a transaction: open them, attach another
 * (it is linked at once), or unlink one. Unlinking keeps the file, which a
 * capture or another record may still use.
 */
function DetailAttachments({
  transactionId,
  attachments,
  canEdit,
  onChanged,
}: {
  transactionId: string;
  attachments: TransactionDetail["attachments"];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const { t } = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const link = async (ids: string[], message: string) => {
    await clientApi(`/transactions/${transactionId}`, { method: "PATCH", body: { attachmentFileIds: ids } });
    toast.success(message);
    onChanged();
  };

  const attach = async (files: File[]) => {
    if (!files.length) return;
    const room = 10 - attachments.length;
    const chosen = files.slice(0, room);
    const problem = chosen.map((file) => attachmentProblem(file)).find(Boolean);
    if (problem) return void toast.error(problem);
    setBusy(true);
    const uploaded: string[] = [];
    try {
      for (const file of chosen) uploaded.push((await uploadFile(file, "receipt")).id);
      await link(
        [...attachments.map((file) => file.id), ...uploaded],
        uploaded.length === 1 ? t("money.transactions.detail.fileAttached") : t("money.transactions.detail.filesAttached", { count: uploaded.length }),
      );
    } catch (error) {
      for (const id of uploaded) void deleteFile(id).catch(() => undefined);
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const unlink = async (id: string) => {
    setBusy(true);
    try {
      await link(
        attachments.filter((file) => file.id !== id).map((file) => file.id),
        t("money.transactions.detail.attachmentRemoved"),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (!attachments.length && !canEdit) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{t("money.transactions.detail.attachments")}</p>
        {canEdit && attachments.length > 0 && attachments.length < 10 && (
          <Button size="xs" variant="ghost" onClick={() => input.current?.click()} loading={busy}>
            <Paperclip aria-hidden /> {t("money.transactions.detail.attach")}
          </Button>
        )}
      </div>
      {attachments.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {attachments.map((file) => (
            <div key={file.id} className="group relative min-w-0">
              {file.contentType.startsWith("image/") && !/hei[cf]/.test(file.contentType) ? (
                <a href={fileUrl(file.id)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-border">
                  {/* biome-ignore lint/performance/noImgElement: authenticated file route, not a static asset */}
                  <img src={fileUrl(file.id)} alt={file.filename} className="h-32 w-full object-cover" />
                </a>
              ) : (
                <a
                  href={fileUrl(file.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 pe-9 text-sm hover:bg-accent/40"
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate">{file.filename}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
                  </span>
                </a>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => void unlink(file.id)}
                  disabled={busy}
                  className="absolute end-1.5 top-1.5 flex size-6 items-center justify-center rounded-md bg-background/90 text-muted-foreground opacity-0 shadow-xs transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 max-sm:opacity-100"
                  aria-label={t("money.transactions.detail.removeAttachment", { filename: file.filename })}
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void attach([...event.dataTransfer.files]);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Paperclip className="size-4" aria-hidden />}
          {t("money.transactions.detail.attachReceipt")}
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept={ATTACHMENT_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])];
          event.target.value = "";
          void attach(chosen);
        }}
      />
    </div>
  );
}
