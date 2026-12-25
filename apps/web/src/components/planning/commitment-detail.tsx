"use client";

import { formatDay, today } from "@financeos/core";
import { ExternalLink, Pause, Pencil, Play, Square, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Facts, StatusBadge } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { CommitmentDetail, OccurrenceView } from "@/lib/api/types/planning";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { CommitmentFormDialog } from "./commitment-form";
import { ConfirmDialog, OccurrenceTable } from "./occurrence-history";
import { MarkPaidDialog, type PayTarget, SkipDialog, type SkipTarget, undoPayment } from "./payment-dialogs";
import { DueDate, KindIcon } from "./shared";
import { arrowFor, reminderList } from "./wording";

/** One commitment: schedule, payment history, stats and every action on it. */
export function CommitmentDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { money, canWrite, workspace, isBusiness, dateLocale } = useApp();
  const { t, locale } = useLocale();
  const router = useRouter();
  const day = today(workspace.timezone);
  const [detail, setDetail] = useState<CommitmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [skipping, setSkipping] = useState<SkipTarget | null>(null);
  const [undoing, setUndoing] = useState<OccurrenceView | null>(null);
  const [confirm, setConfirm] = useState<"end" | "delete" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (commitmentId: string) => {
    setError(null);
    try {
      setDetail(await clientApi<CommitmentDetail>(`/commitments/${commitmentId}`));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    setDetail(null);
    if (id) void load(id);
  }, [id, load]);

  const reload = () => {
    if (id) void load(id);
    invalidateApiCache("/commitments");
    router.refresh();
  };

  const act = async (key: string, path: string, method: "POST" | "DELETE", message: string) => {
    setBusy(key);
    try {
      const result = await clientApi<{ deleted?: boolean }>(path, { method });
      toast.success(message);
      if (key === "delete" && result?.deleted) {
        onClose();
        invalidateApiCache("/commitments");
        router.refresh();
      } else reload();
      setConfirm(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const payTarget = (o: OccurrenceView): PayTarget | null =>
    detail
      ? {
          occurrenceId: o.id,
          name: detail.name,
          dueDate: o.dueDate,
          amount: o.amount,
          currency: o.currency,
          accountId: detail.accountId,
          direction: detail.direction,
          renewal: Boolean(detail.subscriptionId),
        }
      : null;

  const c = detail;
  return (
    <>
      <Dialog open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
        <DialogPopup className="w-full max-w-xl">
          <DialogHeader>
            <DialogTitle>{c?.name ?? t("planning.commitmentDetail.title")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-5">
            {error && <p className="text-sm text-destructive-foreground">{error}</p>}
            {!c && !error && (
              <div className="space-y-3">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-40 w-full" />
              </div>
            )}
            {c && (
              <>
                <div className="flex items-start gap-3">
                  <KindIcon kind={c.kind} direction={c.direction} className="size-10" />
                  <div className="min-w-0 flex-1">
                    <p className={c.direction === "in" ? "text-2xl font-semibold tabular-nums text-money-in" : "text-2xl font-semibold tabular-nums"}>
                      {money(c.amount, c.currency)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {c.kindLabel} · {c.frequencyLabel}
                      {c.currency !== c.baseCurrency && c.baseAmount !== null ? ` · ≈ ${money(c.baseAmount)}` : ""}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        status={c.overdue ? "overdue" : c.status}
                        label={c.overdue ? t("planning.commitmentDetail.paymentNotRecorded") : undefined}
                      />
                      {c.autoPay && (
                        <StatusBadge
                          status="scheduled"
                          label={c.direction === "in" ? t("planning.commitmentForm.arrivesAutomatically") : t("planning.commitmentDetail.autoPay")}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {c.subscriptionId && (
                  <p className="flex items-center justify-between gap-2 rounded-lg bg-sky-500/10 px-3 py-2 text-sm text-sky-700 dark:text-sky-300">
                    {t("planning.commitmentDetail.subscriptionNotice")}
                    <Link
                      href={`/subscriptions/${c.subscriptionId}`}
                      className="inline-flex shrink-0 items-center gap-1 font-medium underline-offset-4 hover:underline"
                    >
                      {t("planning.commitmentDetail.open")} <ExternalLink className="size-3.5" />
                    </Link>
                  </p>
                )}

                {canWrite && (
                  <div className="flex flex-wrap gap-2">
                    {c.nextOccurrence && c.status === "active" && (
                      <Button
                        size="sm"
                        onClick={() => {
                          const occurrence = c.occurrences.find((o) => o.id === c.nextOccurrence?.id);
                          if (occurrence) setPaying(payTarget(occurrence));
                        }}
                      >
                        {t("planning.commitmentDetail.markAs", {
                          date: formatDay(c.nextOccurrence.dueDate, "short", dateLocale),
                          status: c.direction === "in" ? t("planning.commitmentDetail.received") : t("planning.commitmentDetail.paid"),
                        })}
                      </Button>
                    )}
                    {!c.subscriptionId && (
                      <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                        <Pencil className="size-3.5" /> {t("planning.commitmentDetail.edit")}
                      </Button>
                    )}
                    {c.status === "active" && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={busy === "pause"}
                        onClick={() => void act("pause", `/commitments/${c.id}/pause`, "POST", t("planning.commitmentDetail.pauseToast"))}
                      >
                        <Pause className="size-3.5" /> {t("planning.commitmentDetail.pause")}
                      </Button>
                    )}
                    {c.status !== "active" && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={busy === "resume"}
                        onClick={() => void act("resume", `/commitments/${c.id}/resume`, "POST", t("planning.commitmentDetail.resumed"))}
                      >
                        <Play className="size-3.5" /> {t("planning.commitmentDetail.resume")}
                      </Button>
                    )}
                    {c.status !== "ended" && (
                      <Button size="sm" variant="ghost" onClick={() => setConfirm("end")}>
                        <Square className="size-3.5" /> {t("planning.commitmentDetail.end")}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setConfirm("delete")}>
                      <Trash2 className="size-3.5" /> {t("planning.commitmentDetail.delete")}
                    </Button>
                  </div>
                )}

                <Facts
                  items={[
                    {
                      label: t("planning.commitmentDetail.nextDue"),
                      value:
                        c.status === "active" ? (
                          <DueDate date={c.nextOccurrence?.dueDate ?? c.nextDueDate} today={day} />
                        ) : c.status === "paused" ? (
                          t("planning.commitmentDetail.paused")
                        ) : (
                          t("planning.commitmentDetail.ended")
                        ),
                    },
                    {
                      label: c.direction === "in" ? t("planning.commitmentDetail.from") : t("planning.commitmentDetail.paidTo"),
                      value: c.payee ?? c.counterpartyName ?? "—",
                    },
                    {
                      label: c.direction === "in" ? t("planning.commitmentDetail.into") : t("planning.commitmentDetail.paidFrom"),
                      value: c.accountName ?? "—",
                    },
                    c.liabilityName
                      ? { label: t("planning.commitmentDetail.loan"), value: c.liabilityName }
                      : { label: t("planning.commitmentDetail.category"), value: c.categoryName ?? t("planning.commitmentDetail.uncategorized") },
                    isBusiness ? { label: t("planning.commitmentDetail.project"), value: c.projectName ?? t("planning.shared.noProject") } : false,
                    {
                      label: t("planning.commitmentDetail.schedule"),
                      value: `${formatDay(c.startDate, "medium", dateLocale)}${c.endDate ? ` ${arrowFor(locale)} ${formatDay(c.endDate, "medium", dateLocale)}` : ""}`,
                    },
                    {
                      label: t("planning.commitmentDetail.monthlyEquivalent"),
                      value: (
                        <span className="tabular-nums">
                          {money(c.monthlyEquivalentBase ?? c.monthlyEquivalent, c.monthlyEquivalentBase !== null ? undefined : c.currency)}
                        </span>
                      ),
                    },
                    {
                      label: t("planning.commitmentDetail.year"),
                      value: (
                        <span className="tabular-nums">{money(c.annualizedBase ?? c.annualized, c.annualizedBase !== null ? undefined : c.currency)}</span>
                      ),
                    },
                    {
                      label: t("planning.commitmentDetail.reminders"),
                      value: reminderList(c.effectiveReminderOffsets, t, locale) || t("planning.commitmentDetail.none"),
                    },
                    {
                      label: t("planning.commitmentDetail.paidSoFar"),
                      value: c.stats.transactionsHref ? (
                        <Link
                          href={c.stats.transactionsHref}
                          className="tabular-nums hover:underline"
                        >{`${c.stats.paidCount} · ${money(c.stats.totalPaidBase)}`}</Link>
                      ) : (
                        t("planning.commitmentDetail.nothingYet")
                      ),
                    },
                  ]}
                />
                {c.notes && <p className="whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-sm">{c.notes}</p>}

                {c.upcoming.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">{t("planning.commitmentDetail.comingUp")}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {c.upcoming.map((u) => (
                        <span key={u.date} className="rounded-md bg-muted px-2 py-1 text-xs tabular-nums">
                          {formatDay(u.date, "short", dateLocale)} · {money(u.amount, u.currency)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">{t("planning.commitmentDetail.history")}</p>
                  <OccurrenceTable
                    occurrences={c.occurrences}
                    canWrite={canWrite}
                    renewal={Boolean(c.subscriptionId)}
                    incoming={c.direction === "in"}
                    onPay={(o) => setPaying(payTarget(o))}
                    onSkip={(o) => setSkipping({ occurrenceId: o.id, name: c.name, dueDate: o.dueDate })}
                    onUndo={setUndoing}
                  />
                </div>
              </>
            )}
          </DialogPanel>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={onClose}>
              {t("planning.commitmentDetail.close")}
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>

      <CommitmentFormDialog open={editing} onOpenChange={setEditing} commitment={c} onSaved={() => reload()} />
      <MarkPaidDialog target={paying} onClose={() => setPaying(null)} onDone={() => reload()} />
      <SkipDialog
        target={skipping}
        onClose={() => {
          setSkipping(null);
          reload();
        }}
      />
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={(open) => !open && setUndoing(null)}
        title={t("planning.commitmentDetail.undoTitle")}
        description={undoing?.transaction?.createdByPayment ? t("planning.commitmentDetail.undoVoided") : t("planning.commitmentDetail.undoUnlinked")}
        confirmLabel={t("planning.commitmentDetail.undoPayment")}
        busy={busy === "undo"}
        onConfirm={async () => {
          if (!undoing) return;
          setBusy("undo");
          if (await undoPayment(undoing.id, router, t)) {
            setUndoing(null);
            reload();
          }
          setBusy(null);
        }}
      />
      <ConfirmDialog
        open={confirm === "end"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("planning.commitmentDetail.endTitle", { name: c?.name ?? t("planning.commitmentDetail.title") })}
        description={t("planning.commitmentDetail.endDescription")}
        confirmLabel={t("planning.commitmentDetail.endConfirm")}
        busy={busy === "end"}
        onConfirm={() => c && void act("end", `/commitments/${c.id}/end`, "POST", t("planning.commitmentDetail.endedToast"))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("planning.commitmentDetail.deleteTitle", { name: c?.name ?? t("planning.commitmentDetail.title") })}
        description={c?.stats.paidCount ? t("planning.commitmentDetail.deleteWithHistory") : t("planning.commitmentDetail.deleteWithoutHistory")}
        confirmLabel={c?.stats.paidCount ? t("planning.commitmentDetail.endAndKeep") : t("planning.commitmentDetail.delete")}
        busy={busy === "delete"}
        onConfirm={() =>
          c &&
          void act(
            "delete",
            `/commitments/${c.id}`,
            "DELETE",
            c.stats.paidCount ? t("planning.commitmentDetail.keptToast") : t("planning.commitmentDetail.deletedToast"),
          )
        }
      />
    </>
  );
}
