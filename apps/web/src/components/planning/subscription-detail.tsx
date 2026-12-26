"use client";

import { DEFAULT_REMINDER_OFFSETS, formatDay, relativeDays, today } from "@financeos/core";
import { Ban, CalendarClock, CheckCircle2, MoreHorizontal, Paperclip, Pause, Pencil, Play, Receipt, Trash2, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { CategoryChip, EmptyNote, Facts, Section, StatCard } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menu";
import { clientApi, errorMessage } from "@/lib/api/client";
import { fileUrl } from "@/lib/api/files";
import type { OccurrenceView, SubscriptionDetail } from "@/lib/api/types/planning";
import { cn } from "@/lib/cn";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { ConfirmDialog, OccurrenceTable } from "./occurrence-history";
import { MarkPaidDialog, type PayTarget, SkipDialog, type SkipTarget, undoPayment } from "./payment-dialogs";
import { AutoRenewBadge, DueDate, Field, PriceChangeBadge, renewalStatement } from "./shared";
import { SubscriptionFormDialog } from "./subscription-form";
import { StatusMenu } from "./subscription-status";
import { arrowFor, reminderList, signedPercent } from "./wording";

export function SubscriptionDetailView({ subscription: s }: { subscription: SubscriptionDetail }) {
  const { money, canWrite, workspace, isBusiness } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const router = useRouter();
  const id = useId();
  const day = today(workspace.timezone);
  const d = (key: string, vars?: Record<string, string | number>) => t(`subscriptionsUi.detail.${key}` as MessageKey, vars);
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [skipping, setSkipping] = useState<SkipTarget | null>(null);
  const [undoing, setUndoing] = useState<OccurrenceView | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [effectiveDate, setEffectiveDate] = useState(s.expiryDate ?? s.nextRenewalDate ?? day);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const statement = renewalStatement(s, money, t, dateLocale);
  const stopped = s.derivedStatus === "cancelled" || s.derivedStatus === "cancellation_pending" || s.derivedStatus === "expired";
  const paused = s.derivedStatus === "paused";
  const next = s.renewals.find((o) => o.id === s.nextOccurrenceId) ?? null;
  const fmt = (value: string, style: "short" | "medium" = "medium") => formatDay(value, style, dateLocale);

  const payTarget = (o: OccurrenceView): PayTarget => ({
    occurrenceId: o.id,
    name: s.name,
    dueDate: o.dueDate,
    amount: o.amount,
    currency: o.currency,
    accountId: s.accountId,
    direction: "out",
    renewal: true,
  });

  const act = async (key: string, path: string, body: unknown, message: string) => {
    setBusy(key);
    try {
      await clientApi(path, { method: "POST", body });
      toast.success(message);
      invalidateApiCache("/subscriptions");
      router.refresh();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(null);
    }
  };

  // The page stays mounted while the dates change (a payment, an edit): start from today's figures each time.
  const openCancel = () => {
    setEffectiveDate(s.expiryDate ?? s.nextRenewalDate ?? day);
    setReason("");
    setCancelOpen(true);
  };

  const cancel = async () => {
    if (await act("cancel", `/subscriptions/${s.id}/cancel`, { effectiveDate: effectiveDate || null, reason: reason.trim() || null }, d("cancelledToast"))) {
      setCancelOpen(false);
    }
  };

  const remove = async () => {
    setBusy("delete");
    try {
      const result = await clientApi<{ deleted: boolean; ended: boolean }>(`/subscriptions/${s.id}`, { method: "DELETE" });
      toast.success(result.deleted ? d("deletedToast") : d("keptToast"));
      invalidateApiCache("/subscriptions");
      if (result.deleted) router.push("/subscriptions");
      router.refresh();
      setDeleteOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const reminders = s.reminderOffsets ?? workspace.settings.reminderOffsets ?? DEFAULT_REMINDER_OFFSETS;
  const reminderText = reminderList(reminders, t, locale);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusMenu subscription={s} today={day} />
                <AutoRenewBadge autoRenew={s.autoRenew} />
                {s.categoryName && <CategoryChip name={s.categoryName} icon={s.categoryIcon} />}
              </div>
              <p className="mt-2 text-3xl font-semibold tabular-nums">{money(s.amount, s.currency)}</p>
              <p className="text-sm text-muted-foreground">
                {s.billingLabel}
                {s.currency !== s.baseCurrency && s.baseAmount !== null ? ` · ${d("converted", { amount: money(s.baseAmount) })}` : ""} ·{" "}
                {d("perMonth", { amount: money(s.monthlyEquivalentBase ?? s.monthlyEquivalent, s.monthlyEquivalentBase !== null ? undefined : s.currency) })}
              </p>
            </div>
            {canWrite && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button aria-label={d("moreActions")} size="icon-sm" variant="ghost" />}>
                  <MoreHorizontal className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  <DropdownMenuItem onClick={() => setEditing(true)}>
                    <Pencil className="size-3.5" /> {d("edit")}
                  </DropdownMenuItem>
                  {!stopped &&
                    (paused ? (
                      <DropdownMenuItem onClick={() => void act("resume", `/subscriptions/${s.id}/resume`, undefined, d("resumed"))}>
                        <Play className="size-3.5" /> {d("resume")}
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onClick={() => void act("pause", `/subscriptions/${s.id}/pause`, undefined, d("pausedToast"))}>
                        <Pause className="size-3.5" /> {d("pause")}
                      </DropdownMenuItem>
                    ))}
                  {stopped ? (
                    <DropdownMenuItem onClick={() => void act("resume", `/subscriptions/${s.id}/resume`, undefined, d("reactivated"))}>
                      <Play className="size-3.5" /> {d("reactivate")}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onClick={openCancel}>
                      <Ban className="size-3.5" /> {d("cancel")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                    <Trash2 className="size-3.5" /> {d("delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          <p
            className={cn(
              "rounded-lg px-3 py-2 text-sm",
              statement.tone === "info" && "bg-sky-500/10 text-sky-700 dark:text-sky-300",
              statement.tone === "warn" && "bg-amber-500/10 text-amber-700 dark:text-amber-300",
              statement.tone === "muted" && "bg-muted text-muted-foreground",
            )}
          >
            {statement.text}
          </p>

          {canWrite && (
            <div className="flex flex-wrap gap-2">
              {next && (
                <Button size="sm" onClick={() => setPaying(payTarget(next))}>
                  <CheckCircle2 className="size-3.5" /> {d("markPaid", { date: fmt(next.dueDate, "short") })}
                </Button>
              )}
              {next && (
                <Button size="sm" variant="outline" onClick={() => setSkipping({ occurrenceId: next.id, name: s.name, dueDate: next.dueDate })}>
                  {d("skip")}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> {d("edit")}
              </Button>
              {!stopped && (
                <Button size="sm" variant="ghost" onClick={openCancel}>
                  <Ban className="size-3.5" /> {d("cancelShort")}
                </Button>
              )}
            </div>
          )}
        </div>

        <Section title={d("details")}>
          <Facts
            items={[
              { label: d("facts.provider"), value: s.provider },
              s.planName ? { label: d("facts.plan"), value: s.planName } : false,
              { label: d("facts.nextRenewal"), value: <DueDate date={s.nextRenewalDate} today={day} /> },
              { label: d("facts.expiryDate"), value: s.expiryDate ? <DueDate date={s.expiryDate} today={day} /> : "—" },
              {
                label: d("facts.cancellationDeadline"),
                value: s.cancellationDeadline ? <DueDate date={s.cancellationDeadline} today={day} /> : d("facts.noDeadline"),
              },
              s.trialEndsOn ? { label: d("facts.trialEnds"), value: <DueDate date={s.trialEndsOn} today={day} /> } : false,
              { label: d("facts.purchased"), value: s.purchaseDate ? fmt(s.purchaseDate) : "—" },
              { label: d("facts.started"), value: s.startDate ? fmt(s.startDate) : "—" },
              s.cancelledAt ? { label: d("facts.cancelled"), value: fmt(s.cancelledAt.slice(0, 10)) } : false,
              { label: d("facts.paidFrom"), value: s.accountName ?? "—" },
              { label: d("facts.category"), value: s.categoryName ?? d("uncategorized") },
              isBusiness ? { label: d("facts.project"), value: s.projectName ?? d("noProject") } : false,
              {
                label: d("facts.annualCost"),
                value: <span className="tabular-nums">{money(s.annualCostBase ?? s.annualCost, s.annualCostBase !== null ? undefined : s.currency)}</span>,
              },
              {
                label: d("facts.reminders"),
                value: s.reminderOffsets ? reminderText || t("planning.commitmentDetail.none") : d("defaultReminders", { reminders: reminderText }),
              },
              {
                label: d("facts.invoice"),
                value: s.attachmentFileId ? (
                  <a
                    href={fileUrl(s.attachmentFileId)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                  >
                    <Paperclip className="size-3.5" aria-hidden /> {d("open")}
                  </a>
                ) : canWrite ? (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {d("attach")}
                  </button>
                ) : (
                  "—"
                ),
              },
            ]}
          />
          {s.notes && <p className="whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-sm">{s.notes}</p>}
        </Section>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Receipt}
          label={d("stats.renewalsPaid")}
          value={s.stats.paidCount}
          hint={s.stats.skippedCount ? d("stats.skipped", { count: s.stats.skippedCount }) : d("stats.sincePurchase")}
        />
        <StatCard
          icon={Wallet}
          label={d("stats.totalPaid")}
          value={money(s.stats.totalPaidBase)}
          hint={d("stats.fromTransactions")}
          href={s.stats.transactionsHref ?? undefined}
        />
        <StatCard
          icon={CalendarClock}
          label={d("stats.lastPaid")}
          value={s.stats.lastPaidOn ? fmt(s.stats.lastPaidOn, "short") : "—"}
          hint={s.stats.lastPaidOn ? relativeDays(s.stats.lastPaidOn, day, locale) : d("stats.noPayment")}
        />
        <StatCard
          icon={TrendingUp}
          label={d("stats.priceChanges")}
          value={s.priceChanges.length}
          hint={
            s.priceChanges[0]
              ? d("stats.latest", {
                  percent: s.priceChanges[0].percent !== null ? signedPercent(s.priceChanges[0].percent) : "",
                })
              : d("stats.samePrice")
          }
          tone={s.priceChanges[0]?.direction === "increase" ? "warn" : "default"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <Section title={d("renewalHistory")} hint={d("renewalHistoryHint")} href={s.stats.transactionsHref ?? undefined} linkLabel={d("allPayments")}>
          <OccurrenceTable
            renewal
            occurrences={s.renewals}
            canWrite={canWrite}
            onPay={(o) => setPaying(payTarget(o))}
            onSkip={(o) => setSkipping({ occurrenceId: o.id, name: s.name, dueDate: o.dueDate })}
            onUndo={setUndoing}
          />
        </Section>
        <div className="space-y-4">
          <Section title={d("upcomingRenewals")}>
            {s.upcomingRenewals.length === 0 ? (
              <EmptyNote>{d("noRenewals")}</EmptyNote>
            ) : (
              <ul className="divide-y divide-border">
                {s.upcomingRenewals.map((r) => (
                  <li key={r.date} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <DueDate date={r.date} today={day} />
                    <span className="font-medium tabular-nums">{money(r.amount, r.currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {s.priceChanges.length > 0 && (
            <Section title={d("priceChangesTitle")}>
              <ul className="space-y-2">
                {s.priceChanges.map((p) => (
                  <li key={p.occurrenceId} className="text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span>{fmt(p.paidOn ?? p.dueDate)}</span>
                      <PriceChangeBadge change={p} money={money} currency={p.currency} />
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {p.previousTransactionId ? (
                        <Link className="hover:text-foreground hover:underline" href={`/transactions?period=all_time&ids=${p.previousTransactionId}`}>
                          {money(p.previous, p.currency)}
                        </Link>
                      ) : (
                        money(p.previous, p.currency)
                      )}{" "}
                      {arrowFor(locale)}{" "}
                      {p.transactionId ? (
                        <Link className="hover:text-foreground hover:underline" href={`/transactions?period=all_time&ids=${p.transactionId}`}>
                          {money(p.current, p.currency)}
                        </Link>
                      ) : (
                        money(p.current, p.currency)
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>

      <SubscriptionFormDialog open={editing} onOpenChange={setEditing} subscription={s} />
      <MarkPaidDialog target={paying} onClose={() => setPaying(null)} />
      <SkipDialog target={skipping} onClose={() => setSkipping(null)} />
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={(open) => !open && setUndoing(null)}
        title={d("undo.title")}
        description={undoing?.transaction?.createdByPayment ? d("undo.createdByPayment") : undoing?.transaction ? d("undo.linked") : d("undo.plain")}
        confirmLabel={d("undo.confirm")}
        busy={busy === "undo"}
        onConfirm={async () => {
          if (!undoing) return;
          setBusy("undo");
          if (await undoPayment(undoing.id, router, t)) setUndoing(null);
          setBusy(null);
        }}
      />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={d("cancelTitle", { name: s.name })}
        description={d("cancelDescription")}
        confirmLabel={d("cancelConfirm")}
        busy={busy === "cancel"}
        onConfirm={() => void cancel()}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label={d("accessEnds")} htmlFor={`${id}-effective`}>
            <Input id={`${id}-effective`} type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
          </Field>
          <Field label={d("reason")} htmlFor={`${id}-reason`}>
            <Input id={`${id}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("subscriptionsUi.form.optional")} />
          </Field>
        </div>
      </ConfirmDialog>
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={d("deleteTitle", { name: s.name })}
        description={s.stats.paidCount ? d("deleteWithHistory") : d("deleteEmpty")}
        confirmLabel={s.stats.paidCount ? d("cancelAndKeep") : d("deleteConfirm")}
        busy={busy === "delete"}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
