"use client";

import { COMMON_CURRENCIES, formatDay, type InboxKind, latinDigitsLocale, minorToInput, parseMoneyInput } from "@financeos/core";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BellOff,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  type LucideIcon,
  PlugZap,
  Repeat,
  RotateCcw,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { TONE, type Tone } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Account, Category, TransactionPage } from "@/lib/api/types";
import type { BillingCycle, DuplicateResolution, InboxItemView, TrackResult } from "@/lib/api/types/ai";
import { cn } from "@/lib/cn";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";
import { captureTimeAgo, transactionsHref } from "./shared";

/** How inbox kinds are grouped on the page, in order of urgency. */
export const KIND_GROUPS: Array<{ id: string; title: MessageKey; hint: MessageKey; kinds: InboxKind[] }> = [
  { id: "duplicates", title: "ai.inboxItems.possibleDuplicates", hint: "ai.inboxItems.theSameMoneyRecordedTwiceKeepOne", kinds: ["duplicate"] },
  { id: "integrations", title: "ai.inboxItems.integrationProblems", hint: "ai.inboxItems.aConnectionNeedsAttentionBeforeItCan", kinds: ["integration_error"] },
  {
    id: "anomalies",
    title: "ai.inboxItems.unusualActivity",
    hint: "ai.inboxItems.spendingWellAboveItsOwnPatternWith",
    kinds: ["anomaly", "large_transaction"],
  },
  {
    id: "recurring",
    title: "ai.inboxItems.recurringChargesAndSubscriptions",
    hint: "ai.inboxItems.trackThemToGetRemindedBeforeThey",
    kinds: ["recurring_candidate", "subscription_candidate"],
  },
  {
    id: "warnings",
    title: "ai.inboxItems.warnings",
    hint: "ai.inboxItems.budgetsRenewalsPriceChangesAndMoneyOwed",
    kinds: ["budget_warning", "forecast_warning", "price_change", "renewal", "receivable_overdue"],
  },
  { id: "observations", title: "ai.inboxItems.observations", hint: "ai.inboxItems.worthKnowingNothingToDo", kinds: ["observation"] },
];

const SEVERITY: Record<InboxItemView["severity"], { tone: Tone; icon: LucideIcon }> = {
  critical: { tone: "danger", icon: AlertOctagon },
  warning: { tone: "warn", icon: AlertTriangle },
  info: { tone: "info", icon: Info },
  success: { tone: "good", icon: CheckCircle2 },
};

const KIND_ICON: Partial<Record<InboxKind, LucideIcon>> = {
  duplicate: Copy,
  recurring_candidate: Repeat,
  subscription_candidate: Repeat,
  anomaly: TrendingUp,
  large_transaction: TrendingUp,
  integration_error: PlugZap,
};

const CADENCE_LABELS: Partial<Record<string, MessageKey>> = {
  weekly: "ai.inboxItems.weekly",
  monthly: "ai.inboxItems.monthly",
  quarterly: "ai.inboxItems.quarterly",
  half_yearly: "ai.inboxItems.every6Months",
  yearly: "ai.inboxItems.yearly",
  custom: "ai.inboxItems.custom",
};

type Data = InboxItemView["data"] & {
  expected?: number;
  actual?: number;
  percentChange?: number;
  currency?: string;
  amount?: number;
  cadence?: string;
  nextExpected?: string | null;
  occurrences?: number;
  merchant?: string;
  captureId?: string;
  reasons?: string[];
  score?: number;
  metric?: string;
  subscription?: {
    provider?: string;
    planName?: string | null;
    billingCycle?: string | null;
    nextRenewalDate?: string | null;
    renewalAmount?: number | null;
    currency?: string | null;
    autoRenew?: boolean | null;
  };
};

function cadenceLabel(cadence: string, t: ReturnType<typeof useLocale>["t"]) {
  const key = CADENCE_LABELS[cadence];
  return key ? t(key) : cadence;
}

function useAct(item: InboxItemView) {
  const { t } = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (action: "resolve" | "dismiss" | "snooze" | "reopen", snoozeDays?: number) => {
    setBusy(action);
    try {
      await clientApi(`/inbox/${item.id}/action`, { method: "POST", body: { action, ...(snoozeDays ? { snoozeDays } : {}) } });
      toast.success(
        action === "snooze"
          ? t("ai.inboxItems.snoozedForDaysDayPlural", { days: snoozeDays ?? 1, plural: snoozeDays === 1 ? "" : "s" })
          : action === "reopen"
            ? t("ai.inboxItems.reopened")
            : action === "resolve"
              ? t("ai.inboxItems.markedAsDone")
              : t("ai.inboxItems.dismissed"),
      );
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };
  return { act, busy };
}

/** One inbox item: what was found, the evidence, and what can be done about it. */
export function InboxItemCard({ item, categories }: { item: InboxItemView; categories: Category[] }) {
  const { t, locale } = useLocale();
  const { money, canWrite } = useApp();
  const { act, busy } = useAct(item);
  const [tracking, setTracking] = useState<"subscription" | "commitment" | null>(null);
  const data = item.data as Data;
  const severity = SEVERITY[item.severity];
  const Icon = KIND_ICON[item.kind] ?? severity.icon;
  const has = (action: InboxItemView["actions"][number]) => item.actions.includes(action);
  const href =
    typeof data.href === "string" && data.href.startsWith("/transactions")
      ? data.href
      : data.transactionIds?.length
        ? transactionsHref(data.transactionIds)
        : null;
  const captureHref = typeof data.captureId === "string" ? `/capture/${data.captureId}?from=inbox` : null;
  const otherHref = typeof data.href === "string" && !data.href.startsWith("/transactions") && !data.href.startsWith("/capture") ? data.href : null;
  const closed = item.status === "resolved" || item.status === "dismissed";
  // The API stores the English title and body, plus translations in data.i18n; show the user's language when present.
  const copy = (data as { i18n?: Partial<Record<string, { title?: string; body?: string }>> }).i18n?.[locale];

  return (
    <li className={cn("rounded-xl border border-border bg-card", closed && "opacity-75")}>
      <div className="flex gap-3 p-4">
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", TONE[severity.tone])}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <p className="text-sm font-medium">{copy?.title ?? item.title}</p>
              {(copy?.body ?? item.body) && <p className="text-sm text-muted-foreground">{copy?.body ?? item.body}</p>}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {t(`ai.inboxItems.${item.kind}`)} · {captureTimeAgo(item.createdAt, locale)}
              {item.status === "snoozed" &&
                item.snoozedUntil &&
                t("ai.inboxItems.snoozedUntilDate", {
                  date: new Date(item.snoozedUntil).toLocaleDateString(latinDigitsLocale(locale === "en" ? "en-GB" : locale), {
                    day: "numeric",
                    month: "short",
                  }),
                })}
            </span>
          </div>

          {(item.kind === "anomaly" || item.kind === "large_transaction") && typeof data.actual === "number" && typeof data.expected === "number" && (
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">{t("ai.inboxItems.usually")}</dt>
                <dd className="tabular-nums">{money(data.expected, data.currency)}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">{t("ai.inboxItems.thisTime")}</dt>
                <dd className="font-medium tabular-nums">{money(data.actual, data.currency)}</dd>
              </div>
              {typeof data.percentChange === "number" && (
                <div className="flex gap-1.5">
                  <dt className="text-muted-foreground">{t("ai.inboxItems.change")}</dt>
                  <dd
                    dir="ltr"
                    className={cn(
                      "font-medium tabular-nums",
                      data.percentChange > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400",
                    )}
                  >
                    {data.percentChange > 0 ? "+" : ""}
                    {data.percentChange}%
                  </dd>
                </div>
              )}
              {data.transactionIds?.length ? (
                <span className="text-muted-foreground">{t("ai.inboxItems.transactionsBehindIt", { count: data.transactionIds.length })}</span>
              ) : null}
            </dl>
          )}

          {(item.kind === "recurring_candidate" || item.kind === "subscription_candidate") && (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {data.cadence && <span>{cadenceLabel(data.cadence, t)}</span>}
              {typeof data.amount === "number" && data.currency && (
                <span className="tabular-nums">{t("ai.inboxItems.aboutAmount", { amount: money(data.amount, data.currency) })}</span>
              )}
              {typeof data.occurrences === "number" && <span>{t("ai.inboxItems.paymentsSeen", { count: data.occurrences })}</span>}
              {data.nextExpected && <span>{t("ai.inboxItems.estimatedNext", { date: formatDay(data.nextExpected, "medium", locale) })}</span>}
            </p>
          )}

          {item.kind === "duplicate" && (data.transactionIds?.length ?? 0) >= 2 && !closed && <DuplicateCompare item={item} canWrite={canWrite} />}

          {item.kind === "duplicate" && closed && typeof data.resolution === "string" && (
            <p className="text-xs text-muted-foreground">
              {data.resolution === "both"
                ? t("ai.inboxItems.keptBoth")
                : t("ai.inboxItems.keptTheChoiceOneTheOtherWas", {
                    choice: data.resolution === "first" ? t("ai.inboxItems.keptFirst") : t("ai.inboxItems.keptSecond"),
                  })}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {canWrite && has("track_subscription") && (
              <Button size="xs" onClick={() => setTracking("subscription")}>
                <Repeat className="size-3" />
                {t("ai.inboxItems.trackAsSubscription")}
              </Button>
            )}
            {canWrite && has("track_commitment") && (
              <Button size="xs" variant="outline" onClick={() => setTracking("commitment")}>
                {t("ai.inboxItems.trackAsCommitment")}
              </Button>
            )}
            {captureHref && (
              <Button size="xs" variant="outline" render={<Link href={captureHref} />}>
                <Camera className="size-3" />
                {t("ai.inboxItems.reviewCapture")}
              </Button>
            )}
            {href && (
              <Button size="xs" variant="outline" render={<Link href={href} />}>
                {t("ai.inboxItems.viewTransactions")}
                <ArrowRight className="size-3 rtl:rotate-180" />
              </Button>
            )}
            {otherHref && (
              <Button size="xs" variant="outline" render={<Link href={otherHref} />}>
                {t("ai.inboxItems.open")}
                <ExternalLink className="size-3" />
              </Button>
            )}
            <span className="flex-1" />
            {canWrite && has("resolve") && (
              <Button size="xs" variant="ghost" loading={busy === "resolve"} onClick={() => void act("resolve")}>
                <Check className="size-3" />
                {t("ai.inboxItems.done")}
              </Button>
            )}
            {canWrite && has("snooze") && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="xs" variant="ghost" loading={busy === "snooze"} />}>
                  <BellOff className="size-3" />
                  {t("ai.inboxItems.snooze")}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {[1, 7, 30].map((days) => (
                    <DropdownMenuItem key={days} onClick={() => void act("snooze", days)}>
                      {days === 1 ? t("ai.inboxItems.untilTomorrow") : t(days > 10 ? "ai.inboxItems.forManyDays" : "ai.inboxItems.forDaysDays", { days })}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {canWrite && has("dismiss") && (
              <Button size="xs" variant="ghost" loading={busy === "dismiss"} onClick={() => void act("dismiss")}>
                <X className="size-3" />
                {t("ai.inboxItems.dismiss")}
              </Button>
            )}
            {canWrite && has("reopen") && (
              <Button size="xs" variant="ghost" loading={busy === "reopen"} onClick={() => void act("reopen")}>
                <RotateCcw className="size-3" />
                {t("ai.inboxItems.reopen")}
              </Button>
            )}
          </div>
        </div>
      </div>
      {tracking && <TrackDialog item={item} kind={tracking} categories={categories} onClose={() => setTracking(null)} />}
    </li>
  );
}

/** The two transactions side by side, and the three ways to settle it. */
function DuplicateCompare({ item, canWrite }: { item: InboxItemView; canWrite: boolean }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { money } = useApp();
  const ids = (item.data.transactionIds ?? []).slice(0, 2);
  const { data, loading } = useApi<TransactionPage>("/transactions", { ids: ids.join(","), status: "draft,pending,posted,void", pageSize: 2 });
  const [busy, setBusy] = useState<string | null>(null);
  const rows = ids.map((id) => data?.items.find((t) => t.id === id) ?? null);
  // A deleted transaction cannot be the one to keep. A deleted draft is gone from the list altogether.
  const gone = (index: number) => Boolean(data) && (!rows[index] || rows[index]?.status === "void");
  const canKeep = (which: "keep_first" | "keep_second" | "keep_both") => item.actions.includes(which);

  const keep = async (keepWhich: "both" | "first" | "second") => {
    setBusy(keepWhich);
    try {
      const result = await clientApi<DuplicateResolution>(`/inbox/${item.id}/duplicate`, { method: "POST", body: { keep: keepWhich } });
      toast.success(result.voidedTransactionId ? t("ai.inboxItems.duplicateRemoved") : t("ai.inboxItems.keptBoth2"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {rows.map((tx, index) =>
          tx ? (
            <div key={tx.id} className="space-y-1 rounded-lg border border-border bg-background p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-muted-foreground">
                  {index === 0 ? t("ai.inboxItems.first") : t("ai.inboxItems.second")}
                  {gone(index) && ` · ${t("ai.inboxItems.alreadyDeleted")}`}
                </span>
                <span className={cn("text-sm font-semibold tabular-nums", tx.direction === "in" && "text-money-in")}>{money(tx.amount, tx.currency)}</span>
              </div>
              <p className="truncate text-sm">{tx.counterpartyName ?? tx.merchant ?? tx.description ?? "—"}</p>
              <p className="text-muted-foreground">
                {formatDay(tx.date, "medium", locale)} · {tx.accountName ?? t("ai.inboxItems.noAccount")} · {t(`money.transactions.sources.${tx.source}`)}
              </p>
              {tx.reference && <p className="font-mono text-muted-foreground">{tx.reference}</p>}
              <Link
                href={transactionsHref([tx.id])}
                className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t("ai.inboxItems.open")}
                <ExternalLink className="size-3" />
              </Link>
            </div>
          ) : gone(index) ? (
            <p key={ids[index] ?? index} className="rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground">
              {index === 0 ? t("ai.inboxItems.first") : t("ai.inboxItems.second")} · {t("ai.inboxItems.alreadyDeleted")}
            </p>
          ) : (
            <Skeleton key={ids[index] ?? index} className={cn("h-28 rounded-lg", !loading && "animate-none")} />
          ),
        )}
      </div>
      {typeof item.data.score === "number" && Array.isArray(item.data.reasons) && (
        <p className="text-xs text-muted-foreground">
          {(item.data.reasons as string[]).join(", ")} · {t("ai.inboxItems.similarity", { score: Math.round((item.data.score as number) * 100) })}
        </p>
      )}
      {canWrite && (
        <div className="flex flex-wrap gap-1.5">
          {canKeep("keep_first") && (
            <Button size="xs" variant="outline" loading={busy === "first"} disabled={busy !== null || gone(0)} onClick={() => void keep("first")}>
              {t("ai.inboxItems.keepFirst")}
            </Button>
          )}
          {canKeep("keep_second") && (
            <Button size="xs" variant="outline" loading={busy === "second"} disabled={busy !== null || gone(1)} onClick={() => void keep("second")}>
              {t("ai.inboxItems.keepSecond")}
            </Button>
          )}
          {canKeep("keep_both") && (
            <Button size="xs" variant="ghost" loading={busy === "both"} disabled={busy !== null} onClick={() => void keep("both")}>
              {t("ai.inboxItems.keepBothTheyreDifferent")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

const CYCLES: Array<{ value: BillingCycle; label: MessageKey }> = [
  { value: "monthly", label: "ai.inboxItems.monthly" },
  { value: "quarterly", label: "ai.inboxItems.quarterly" },
  { value: "half_yearly", label: "ai.inboxItems.every6Months" },
  { value: "yearly", label: "ai.inboxItems.yearly" },
];

/** Turns a recurring or subscription candidate into tracking, prefilled from what was detected. */
function TrackDialog({
  item,
  kind,
  categories,
  onClose,
}: {
  item: InboxItemView;
  kind: "subscription" | "commitment";
  categories: Category[];
  onClose: () => void;
}) {
  const { t } = useLocale();
  const id = useId();
  const router = useRouter();
  const { workspace } = useApp();
  const data = item.data as Data;
  const suggestion = data.subscription;
  const accounts = useApi<Account[]>("/accounts");
  const currency0 = suggestion?.currency ?? data.currency ?? workspace.baseCurrency;
  const amount0 = suggestion?.renewalAmount ?? data.amount ?? null;
  const cycle0 = (suggestion?.billingCycle ?? data.cadence ?? "") as string;
  const [name, setName] = useState(suggestion?.provider ?? data.merchant ?? "");
  const [amount, setAmount] = useState(amount0 ? minorToInput(amount0, currency0) : "");
  const [currency, setCurrency] = useState(currency0);
  const [cycle, setCycle] = useState<BillingCycle | "">(CYCLES.some((c) => c.value === cycle0) ? (cycle0 as BillingCycle) : "");
  const [nextDate, setNextDate] = useState(suggestion?.nextRenewalDate ?? data.nextExpected ?? "");
  const [accountId, setAccountId] = useState("");
  const cycleLabel = CYCLES.find((option) => option.value === cycle)?.label;
  const [categoryId, setCategoryId] = useState("");
  const [autoRenew, setAutoRenew] = useState(suggestion?.autoRenew ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const expenseCategories = categories.filter((c) => c.kind === "expense" && !c.archived);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const minor = amount.trim() ? parseMoneyInput(amount, currency) : null;
    if (amount.trim() && !minor) return setError(t("ai.inboxItems.enterTheAmountInCurrency", { currency: currency }));
    if (!nextDate) return setError(t("ai.inboxItems.enterWhenItsNextDue"));
    setSaving(true);
    setError(null);
    try {
      const result = await clientApi<TrackResult>(`/inbox/${item.id}/track`, {
        method: "POST",
        body: {
          kind,
          name: name.trim() || undefined,
          ...(minor ? { amount: minor, currency } : {}),
          ...(cycle ? { billingCycle: cycle } : {}),
          nextRenewalDate: nextDate,
          accountId: accountId || undefined,
          categoryId: categoryId || undefined,
          ...(kind === "subscription" ? { autoRenew } : {}),
        },
      });
      const target = result.subscriptionId ? `/subscriptions/${result.subscriptionId}` : `/commitments?focus=${result.commitmentId}`;
      toast.success(kind === "subscription" ? t("ai.inboxItems.subscriptionTracked") : t("ai.inboxItems.commitmentTracked"), {
        description: result.purchaseTransactionId ? t("ai.inboxItems.theLatestChargeIsLinkedAsIts") : undefined,
        action: { label: t("ai.inboxItems.open"), onClick: () => router.push(target) },
      });
      onClose();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{kind === "subscription" ? t("ai.inboxItems.trackAsASubscription") : t("ai.inboxItems.trackAsACommitment")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {kind === "subscription" ? t("ai.inboxItems.youllBeRemindedBeforeEachRenewalAnd") : t("ai.inboxItems.aScheduledPaymentOnYourCalendarAnd")}
            </p>
            <div className="space-y-1">
              <Label htmlFor={`${id}-name`}>{t("ai.inboxItems.name")}</Label>
              <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-amount`}>{t("ai.inboxItems.amountEachTime")}</Label>
                <Input
                  id={`${id}-amount`}
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="tabular-nums"
                  placeholder={t("ai.inboxItems.asDetected")}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-currency`}>{t("ai.inboxItems.currency")}</Label>
                <Select value={currency} onValueChange={(v) => typeof v === "string" && setCurrency(v)}>
                  <SelectTrigger id={`${id}-currency`} className="min-w-0">
                    <SelectValue>{currency}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {[...new Set([currency, ...COMMON_CURRENCIES])].map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-cycle`}>{t("ai.inboxItems.howOften")}</Label>
                <Select value={cycle || null} onValueChange={(v) => typeof v === "string" && setCycle(v as BillingCycle)}>
                  <SelectTrigger id={`${id}-cycle`}>
                    <SelectValue>
                      {cycleLabel
                        ? t(cycleLabel)
                        : data.cadence
                          ? t("ai.inboxItems.cadenceDetected", { cadence: cadenceLabel(data.cadence, t) })
                          : t("ai.inboxItems.choose")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {CYCLES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {t(c.label)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-next`}>{t("ai.inboxItems.nextDue")}</Label>
                <Input id={`${id}-next`} type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-account`}>{t("ai.inboxItems.paidFrom")}</Label>
                <Select value={accountId || null} onValueChange={(v) => typeof v === "string" && setAccountId(v)}>
                  <SelectTrigger id={`${id}-account`}>
                    <SelectValue>{accounts.data?.find((a) => a.id === accountId)?.name ?? t("ai.inboxItems.sameAsTheLastCharge")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(accounts.data ?? []).map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name} · {a.currency}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-category`}>{t("ai.inboxItems.category")}</Label>
                <Select value={categoryId || null} onValueChange={(v) => typeof v === "string" && setCategoryId(v)}>
                  <SelectTrigger id={`${id}-category`}>
                    <SelectValue>{expenseCategories.find((c) => c.id === categoryId)?.name ?? t("ai.inboxItems.sameAsTheLastCharge")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {expenseCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {kind === "subscription" && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                <Label htmlFor={`${id}-auto`} className="font-normal">
                  {t("ai.inboxItems.renewsAutomatically")}
                </Label>
                <Switch id={`${id}-auto`} checked={autoRenew} onCheckedChange={setAutoRenew} />
              </div>
            )}
            {error && (
              <p role="alert" className="rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive-foreground">
                {error}
              </p>
            )}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {t("ai.inboxItems.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {t("ai.inboxItems.trackIt")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
