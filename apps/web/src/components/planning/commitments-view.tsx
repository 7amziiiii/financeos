"use client";

import { addDays, addMonths, COMMITMENT_KINDS, formatDay, latinDigitsLocale } from "@financeos/core";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  MoreHorizontal,
  Plus,
  Repeat,
  Search,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyNote, EmptyState, Pill, ProgressBar, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { AnnualCommitments, CalendarData, CommitmentList, CommitmentView, ScheduleItem, ScheduleTotals, Upcoming } from "@/lib/api/types/planning";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { formatMonth } from "@/lib/format-client";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { CommitmentDetailDrawer } from "./commitment-detail";
import { CommitmentFormDialog } from "./commitment-form";
import { DueActions, MarkPaidDialog, type PayTarget, SkipDialog, type SkipTarget } from "./payment-dialogs";
import {
  COMMITMENT_KIND_MESSAGE_KEYS,
  categoryOptions,
  DueDate,
  KindIcon,
  NONE,
  OptionSelect,
  projectOptions,
  SegmentedTabs,
  useCatalog,
  useQueryNav,
} from "./shared";
import { countText } from "./wording";

export type CommitmentsTab = "upcoming" | "calendar" | "all" | "annual";

/** Query keys that belong to one tab and are dropped when switching. */
const TAB_KEYS = ["days", "month", "year", "status", "q", "subscriptions", "categoryId", "projectId"];

export type CommitmentsViewProps = {
  tab: CommitmentsTab;
  today: string;
  filters: Record<string, string>;
  upcoming?: Upcoming;
  calendar?: { data: CalendarData; month: string };
  all?: CommitmentList;
  annual?: AnnualCommitments;
};

type T = ReturnType<typeof useLocale>["t"];

/** Keys of this screen's own catalog section. */
const cm = (t: T, key: string, vars?: Record<string, string | number>) => t(`subscriptionsUi.commitments.${key}` as MessageKey, vars);

function dayLabel(date: string, today: string, t: T, locale: string) {
  if (date === today) return t("planning.commitmentView.today");
  if (date === addDays(today, 1)) return t("planning.commitmentView.tomorrow");
  if (date === addDays(today, -1)) return t("planning.commitmentView.yesterday");
  return new Intl.DateTimeFormat(latinDigitsLocale(locale === "en" ? "en-GB" : locale), {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function payTargetFor(item: ScheduleItem): PayTarget | null {
  if (!item.occurrenceId) return null;
  return {
    occurrenceId: item.occurrenceId,
    name: item.name,
    dueDate: item.date,
    amount: item.amount,
    currency: item.currency,
    accountId: item.accountId,
    direction: item.direction,
    renewal: Boolean(item.subscriptionId),
  };
}

export function AddCommitmentButton() {
  const { canWrite } = useApp();
  const { t } = useLocale();
  const params = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (params.get("new") === "1") setOpen(true);
  }, [params]);
  if (!canWrite) return null;
  const change = (next: boolean) => {
    setOpen(next);
    if (!next && params.get("new")) {
      const rest = new URLSearchParams(params.toString());
      rest.delete("new");
      router.replace(`/commitments${rest.size ? `?${rest}` : ""}`, { scroll: false });
    }
  };
  return (
    <>
      <Button size="xs" onClick={() => change(true)}>
        <Plus className="size-3.5" /> {t("planning.commitmentView.add")}
      </Button>
      <CommitmentFormDialog open={open} onOpenChange={change} onSaved={(id) => router.push(`/commitments?tab=all&focus=${id}`)} />
    </>
  );
}

export function CommitmentsView(props: CommitmentsViewProps) {
  const { t } = useLocale();
  const { update, pending, params } = useQueryNav();
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [skipping, setSkipping] = useState<SkipTarget | null>(null);
  const focus = params.get("focus");

  const handlers = {
    open: (commitmentId: string) => update({ focus: commitmentId }),
    pay: (item: ScheduleItem) => setPaying(payTargetFor(item)),
    skip: (item: ScheduleItem) => item.occurrenceId && setSkipping({ occurrenceId: item.occurrenceId, name: item.name, dueDate: item.date }),
  };

  return (
    <div className={cn("space-y-4 transition-opacity", pending && "opacity-70")}>
      <SegmentedTabs
        label={t("planning.commitmentView.tabsLabel")}
        value={props.tab}
        options={[
          { value: "upcoming", label: t("planning.commitmentView.upcoming") },
          { value: "calendar", label: t("planning.commitmentView.calendar") },
          { value: "all", label: t("planning.commitmentView.all") },
          { value: "annual", label: t("planning.commitmentView.annual") },
        ]}
        onChange={(tab) => update({ tab: tab === "upcoming" ? null : tab, ...Object.fromEntries(TAB_KEYS.map((key) => [key, null])) })}
        className="w-fit"
      />
      {props.tab === "upcoming" && props.upcoming && <UpcomingTab data={props.upcoming} filters={props.filters} today={props.today} {...handlers} />}
      {props.tab === "calendar" && props.calendar && (
        <CalendarTab data={props.calendar.data} month={props.calendar.month} filters={props.filters} today={props.today} {...handlers} />
      )}
      {props.tab === "all" && props.all && <AllTab list={props.all} filters={props.filters} today={props.today} onOpen={handlers.open} />}
      {props.tab === "annual" && props.annual && <AnnualTab data={props.annual} filters={props.filters} onOpen={handlers.open} />}

      <CommitmentDetailDrawer id={focus} onClose={() => update({ focus: null })} />
      <MarkPaidDialog target={paying} onClose={() => setPaying(null)} />
      <SkipDialog target={skipping} onClose={() => setSkipping(null)} />
    </div>
  );
}

type Handlers = { open: (commitmentId: string) => void; pay: (item: ScheduleItem) => void; skip: (item: ScheduleItem) => void };

function TotalsStrip({ totals, label }: { totals: ScheduleTotals; label: string }) {
  const { money } = useApp();
  const { t, locale } = useLocale();
  const outside = totals.unconverted.filter((u) => !u.paid);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={ArrowUpRight}
          label={t("planning.commitmentView.dueOut", { label })}
          value={money(totals.out)}
          hint={t("planning.commitmentView.items", { count: totals.count })}
        />
        <StatCard
          icon={ArrowDownLeft}
          label={t("planning.commitmentView.expectedIn", { label })}
          value={money(totals.in)}
          tone={totals.in > 0 ? "good" : "default"}
        />
        <StatCard
          icon={Wallet}
          label={t("planning.commitmentView.alreadyPaid")}
          value={money(totals.paidOut)}
          hint={totals.paidIn ? t("planning.commitmentView.received", { amount: money(totals.paidIn) }) : t("planning.commitmentView.inRange")}
        />
        <StatCard
          icon={AlertTriangle}
          label={t("planning.commitmentView.paymentNotRecorded")}
          value={totals.overdueCount}
          tone={totals.overdueCount ? "danger" : "default"}
          hint={totals.overdueCount ? t("planning.commitmentView.pastDue") : t("planning.commitmentView.nothingOverdue")}
        />
      </div>
      {outside.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Pill icon={CircleAlert} tone="warn" href="/settings/currency">
            {cm(t, "notInTotals", { list: outside.map((u) => formatMoney(u.amount, u.currency)).join(locale === "ar-PS" ? "، " : ", ") })}
          </Pill>
        </div>
      )}
    </>
  );
}

function ScheduleRow({ item, open, pay, skip }: { item: ScheduleItem; today: string } & Handlers) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const due = item.status === "scheduled" || item.status === "overdue";
  return (
    <li className={cn("flex items-center gap-3 px-3 py-2.5", item.status === "overdue" && "bg-red-500/5")}>
      <KindIcon kind={item.kind} direction={item.direction} />
      <button type="button" onClick={() => open(item.commitmentId)} className="min-w-0 flex-1 text-start">
        <span className="block truncate text-sm font-medium hover:underline">{item.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {t(COMMITMENT_KIND_MESSAGE_KEYS[item.kind])}
          {item.accountName ? ` · ${item.accountName}` : ""}
          {item.autoPay
            ? ` · ${t(item.direction === "in" ? "planning.commitmentForm.arrivesAutomatically" : "planning.commitmentForm.paidAutomatically")}`
            : ""}
          {item.status === "projected" ? ` · ${t("planning.commitmentView.projected")}` : ""}
          {item.status === "overdue"
            ? ` · ${t("planning.commitmentView.due", { date: formatDay(item.date, "short", locale === "en" ? undefined : locale), days: -item.daysUntil })}`
            : ""}
        </span>
      </button>
      <div className="shrink-0 text-end">
        <div className={cn("text-sm font-medium tabular-nums", item.direction === "in" && "text-money-in", item.status === "paid" && "text-muted-foreground")}>
          {money(item.status === "paid" ? (item.paidAmount ?? item.amount) : item.amount, item.currency, { signed: item.direction === "in" })}
        </div>
        {item.currency !== item.baseCurrency && (
          <div className="text-[11px] text-muted-foreground tabular-nums">
            {item.baseAmount === null ? t("planning.commitmentView.noRate") : t("subscriptionsUi.detail.converted", { amount: money(item.baseAmount) })}
          </div>
        )}
      </div>
      {canWrite && due && item.occurrenceId ? (
        <DueActions compact incoming={item.direction === "in"} onPay={() => pay(item)} onSkip={() => skip(item)} className="hidden sm:flex" />
      ) : item.status === "paid" ? (
        <StatusBadge status="paid" />
      ) : (
        <span className="hidden w-[7.5rem] sm:block" />
      )}
      {canWrite && due && item.occurrenceId && (
        <Button size="xs" variant="outline" className="sm:hidden" onClick={() => pay(item)}>
          {t(item.direction === "in" ? "subscriptionsUi.payments.received" : "subscriptionsUi.payments.paid")}
        </Button>
      )}
    </li>
  );
}

function UpcomingTab({ data, filters, today, ...handlers }: { data: Upcoming; filters: Record<string, string>; today: string } & Handlers) {
  const { update } = useQueryNav();
  const { canWrite } = useApp();
  const { t, locale } = useLocale();
  const [creating, setCreating] = useState(false);
  const overdue = data.items.filter((item) => item.status === "overdue");
  const groups = data.groups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.status !== "overdue") }))
    .filter((group) => group.items.length);
  const { money } = useApp();
  const dateLocale = locale === "en" ? undefined : locale;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs
          label={t("planning.commitmentView.window")}
          value={String(data.days) as "7" | "30" | "90"}
          options={[
            { value: "7", label: countText("days", 7, t, locale) },
            { value: "30", label: countText("days", 30, t, locale) },
            { value: "90", label: countText("days", 90, t, locale) },
          ]}
          onChange={(days) => update({ days: days === "30" ? null : days })}
        />
        <OptionSelect
          size="sm"
          className="w-44"
          value={filters.kind ?? NONE}
          onChange={(v) => update({ kind: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.allKinds") },
            ...COMMITMENT_KINDS.map((kind) => ({ value: kind, label: t(COMMITMENT_KIND_MESSAGE_KEYS[kind]) })),
          ]}
          placeholder={t("planning.commitmentView.allKinds")}
        />
        <OptionSelect
          size="sm"
          className="w-36"
          value={filters.direction ?? NONE}
          onChange={(v) => update({ direction: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.inOut") },
            { value: "out", label: t("planning.commitmentView.moneyOut") },
            { value: "in", label: t("planning.commitmentView.moneyIn") },
          ]}
          placeholder={t("planning.commitmentView.inOut")}
        />
      </div>

      <TotalsStrip totals={data.totals} label={t("planning.commitmentView.withinDays", { days: countText("days", data.days, t, locale) })} />

      {overdue.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-red-500/30 bg-card">
          <div className="flex items-center gap-2 border-b border-red-500/20 bg-red-500/5 px-3 py-2 text-sm font-medium text-red-700 dark:text-red-300">
            <AlertTriangle className="size-4" /> {t("planning.commitmentView.paymentNotRecorded")}
            <span className="text-xs font-normal text-muted-foreground">{t("planning.commitmentView.recordOrSkip")}</span>
          </div>
          <ul className="divide-y divide-border">
            {overdue.map((item) => (
              <ScheduleRow key={item.key} item={item} today={today} {...handlers} />
            ))}
          </ul>
        </section>
      )}

      {groups.length === 0 && overdue.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={
            filters.kind || filters.direction
              ? t("planning.commitmentView.nothingWithFilters")
              : t("planning.commitmentView.nothingNextDays", { days: countText("days", data.days, t, locale) })
          }
          description={t("planning.commitmentView.upcomingDescription")}
          action={
            canWrite ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => setCreating(true)}>
                  <Plus className="size-3.5" /> {t("planning.commitmentView.add")}
                </Button>
                <Button size="sm" variant="outline" render={<Link href="/subscriptions?new=1" />}>
                  <Repeat className="size-3.5" /> {t("planning.commitmentView.addSubscription")}
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {groups.map((group) => (
            <section key={group.date} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-1.5 text-xs">
                <span className={cn("font-medium", group.date === today && "text-foreground")}>
                  {dayLabel(group.date, today, t, locale)}{" "}
                  <span className="font-normal text-muted-foreground">· {formatDay(group.date, "medium", dateLocale)}</span>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {group.totalOut ? cm(t, "outAmount", { amount: money(group.totalOut) }) : ""}
                  {group.totalOut && group.totalIn ? " · " : ""}
                  {group.totalIn ? cm(t, "inAmount", { amount: money(group.totalIn) }) : ""}
                </span>
              </div>
              <ul className="divide-y divide-border">
                {group.items.map((item) => (
                  <ScheduleRow key={item.key} item={item} today={today} {...handlers} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <CommitmentFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function CalendarTab({
  data,
  month,
  filters,
  today,
  ...handlers
}: { data: CalendarData; month: string; filters: Record<string, string> } & Handlers & { today: string }) {
  const { update } = useQueryNav();
  const { money, locale, isBusiness, dateLocale } = useApp();
  const { t, locale: uiLocale } = useLocale();
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(latinDigitsLocale(uiLocale === "ar-PS" ? "ar-PS" : "en-GB"), { weekday: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(2024, 0, i + 1)),
    ),
  );
  const { categories, projects } = useCatalog({ projects: isBusiness });
  const [selected, setSelected] = useState<string | null>(null);
  const byDay = useMemo(() => new Map(data.days.map((d) => [d.date, d])), [data.days]);
  const cells: string[] = [];
  for (let d = data.from; d <= data.to; d = addDays(d, 1)) cells.push(d);
  const monthStart = `${month}-01`;
  const shift = (months: number) => update({ month: addMonths(monthStart, months).slice(0, 7) });
  const selectedDay = selected ? byDay.get(selected) : null;
  const inMonth = data.items.filter((item) => item.date.startsWith(month));
  const monthTotals: ScheduleTotals = {
    count: inMonth.length,
    out: inMonth
      .filter((i) => i.direction === "out" && i.status !== "paid" && i.status !== "skipped" && i.status !== "cancelled")
      .reduce((s, i) => s + (i.baseAmount ?? 0), 0),
    in: inMonth
      .filter((i) => i.direction === "in" && i.status !== "paid" && i.status !== "skipped" && i.status !== "cancelled")
      .reduce((s, i) => s + (i.baseAmount ?? 0), 0),
    paidOut: inMonth.filter((i) => i.direction === "out" && i.status === "paid").reduce((s, i) => s + (i.baseAmount ?? 0), 0),
    paidIn: inMonth.filter((i) => i.direction === "in" && i.status === "paid").reduce((s, i) => s + (i.baseAmount ?? 0), 0),
    overdueCount: inMonth.filter((i) => i.status === "overdue").length,
    unconverted: inMonth
      .filter((i) => i.baseAmount === null)
      .map((i) => ({ currency: i.currency, amount: i.amount, direction: i.direction, paid: i.status === "paid" })),
  };

  const chip = (item: ScheduleItem) => (
    <button
      key={item.key}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        handlers.open(item.commitmentId);
      }}
      title={`${item.name} · ${money(item.amount, item.currency)}`}
      className={cn(
        "flex w-full min-w-0 items-center justify-between gap-1 rounded px-1 py-0.5 text-start text-[11px] leading-tight",
        item.status === "overdue" && "bg-red-500/15 text-red-700 dark:text-red-300",
        item.status === "paid" && "bg-emerald-500/10 text-muted-foreground line-through decoration-muted-foreground/40",
        item.status === "skipped" && "text-muted-foreground line-through",
        item.status === "scheduled" && (item.direction === "in" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-foreground"),
        item.status === "projected" && "border border-dashed border-border text-muted-foreground",
      )}
    >
      <span className="truncate">{item.name}</span>
      <span className="hidden shrink-0 tabular-nums xl:inline">{formatMoney(item.amount, item.currency, { locale, compact: true })}</span>
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="outline" aria-label={t("planning.commitmentView.previousMonth")} onClick={() => shift(-1)}>
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </Button>
          <span className="min-w-32 text-center text-sm font-medium">{formatMonth(month, dateLocale)}</span>
          <Button size="icon-sm" variant="outline" aria-label={t("planning.commitmentView.nextMonth")} onClick={() => shift(1)}>
            <ChevronRight className="size-4 rtl:rotate-180" />
          </Button>
          {month !== today.slice(0, 7) && (
            <Button size="xs" variant="ghost" onClick={() => update({ month: null })}>
              {t("planning.budget.thisMonth")}
            </Button>
          )}
        </div>
        <OptionSelect
          size="sm"
          className="w-40"
          value={filters.kind ?? NONE}
          onChange={(v) => update({ kind: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.allKinds") },
            ...COMMITMENT_KINDS.map((kind) => ({ value: kind, label: t(COMMITMENT_KIND_MESSAGE_KEYS[kind]) })),
          ]}
          placeholder={t("planning.commitmentView.allKinds")}
        />
        <OptionSelect
          size="sm"
          className="w-36"
          value={filters.direction ?? NONE}
          onChange={(v) => update({ direction: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.inOut") },
            { value: "out", label: t("planning.commitmentView.moneyOut") },
            { value: "in", label: t("planning.commitmentView.moneyIn") },
          ]}
          placeholder={t("planning.commitmentView.inOut")}
        />
        <OptionSelect
          size="sm"
          className="w-44"
          value={filters.categoryId ?? NONE}
          onChange={(v) => update({ categoryId: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.allCategories") },
            ...categoryOptions(categories, "expense", "").slice(1),
            ...categoryOptions(categories, "income", "").slice(1),
          ]}
          placeholder={t("planning.commitmentView.allCategories")}
        />
        {isBusiness && (
          <OptionSelect
            size="sm"
            className="w-40"
            value={filters.projectId ?? NONE}
            onChange={(v) => update({ projectId: v })}
            options={[{ value: NONE, label: t("planning.commitmentView.allProjects") }, ...projectOptions(projects, "").slice(1)]}
            placeholder={t("planning.commitmentView.allProjects")}
          />
        )}
      </div>

      <TotalsStrip totals={monthTotals} label={t("planning.commitmentView.inMonth", { month: formatMonth(month, dateLocale, true) })} />

      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <div className="grid grid-cols-7 border-b border-border bg-muted/30 text-center text-xs text-muted-foreground">
          {weekdays.map((d) => (
            <div key={d} className="py-1.5">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((date) => {
            const day = byDay.get(date);
            const items = day?.items ?? [];
            const outside = !date.startsWith(month);
            return (
              // biome-ignore lint/a11y/useSemanticElements: a calendar cell holds block content (the day's items)
              <div
                key={date}
                role="button"
                tabIndex={0}
                onClick={() => setSelected(date === selected ? null : date)}
                onKeyDown={(e) => e.key === "Enter" && setSelected(date)}
                className={cn(
                  "flex min-h-28 min-w-0 cursor-pointer flex-col gap-1 border-b border-e border-border p-1.5 transition-colors hover:bg-accent/30 [&:nth-child(7n)]:border-e-0",
                  outside && "bg-muted/20 text-muted-foreground",
                  selected === date && "bg-accent/40",
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs tabular-nums",
                      date === today && "bg-primary font-semibold text-primary-foreground",
                    )}
                  >
                    {Number(date.slice(8, 10))}
                  </span>
                  {day && (day.totalOut > 0 || day.totalIn > 0) && (
                    <span className="truncate text-[10px] text-muted-foreground tabular-nums">
                      {formatMoney(day.totalOut || day.totalIn, data.baseCurrency, { locale, compact: true })}
                    </span>
                  )}
                </div>
                {items.slice(0, 3).map(chip)}
                {items.length > 3 && (
                  <span className="px-1 text-[11px] text-muted-foreground">{t("planning.commitmentView.more", { count: items.length - 3 })}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-muted" /> {t("planning.commitmentView.scheduled")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border border-dashed border-muted-foreground" /> {t("planning.commitmentView.projectedFromSchedule")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-emerald-500/30" /> {t("planning.commitmentView.paidExpected")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-red-500/40" /> {t("planning.commitmentView.paymentNotRecorded")}
        </span>
      </div>

      {/* The agenda: the selected day on desktop, the whole month on a phone. */}
      <div className={cn(selectedDay ? "" : "md:hidden")}>
        {(selectedDay ? [selectedDay] : data.days.filter((d) => d.date.startsWith(month))).length === 0 ? (
          <EmptyNote>{t("planning.commitmentView.nothingThisMonth")}</EmptyNote>
        ) : (
          <div className="space-y-3">
            {(selectedDay ? [selectedDay] : data.days.filter((d) => d.date.startsWith(month))).map((day) => (
              <section key={day.date} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border bg-muted/30 px-3 py-1.5 text-xs font-medium">
                  {dayLabel(day.date, today, t, uiLocale)} · {formatDay(day.date, "medium", dateLocale)}
                  {selectedDay && (
                    <button type="button" onClick={() => setSelected(null)} className="text-muted-foreground hover:text-foreground">
                      {t("planning.commitmentDetail.close")}
                    </button>
                  )}
                </div>
                <ul className="divide-y divide-border">
                  {day.items.map((item) => (
                    <ScheduleRow key={item.key} item={item} today={today} {...handlers} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AllTab({ list, filters, today, onOpen }: { list: CommitmentList; filters: Record<string, string>; today: string; onOpen: (id: string) => void }) {
  const { money, canWrite } = useApp();
  const { t, locale: uiLocale } = useLocale();
  const { update } = useQueryNav();
  const router = useRouter();
  const [query, setQuery] = useState(filters.q ?? "");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CommitmentView | null>(null);

  useEffect(() => setQuery(filters.q ?? ""), [filters.q]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: debounce on the query only
  useEffect(() => {
    if ((filters.q ?? "") === query) return;
    const timer = setTimeout(() => update({ q: query.trim() || null }), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const statusOptions = [
    { value: NONE, label: cm(t, "statusActivePaused") },
    { value: "active", label: cm(t, "statusActive") },
    { value: "paused", label: cm(t, "statusPaused") },
    { value: "ended", label: cm(t, "statusEnded") },
    { value: "all", label: cm(t, "statusAll") },
  ];

  const act = async (commitment: CommitmentView, action: "pause" | "resume" | "end") => {
    try {
      await clientApi(`/commitments/${commitment.id}/${action}`, { method: "POST" });
      toast.success(
        action === "pause"
          ? cm(t, "pausedToast", { name: commitment.name })
          : action === "resume"
            ? cm(t, "resumedToast", { name: commitment.name })
            : cm(t, "endedToast", { name: commitment.name }),
      );
      invalidateApiCache("/commitments");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const filtered = Boolean(filters.q || filters.kind || filters.status || filters.subscriptions);
  const outside = list.totals.unconverted;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard icon={ArrowUpRight} label={cm(t, "monthlyOutgoing")} value={money(list.totals.monthlyOut)} hint={cm(t, "monthlyOutgoingHint")} />
        <StatCard
          icon={CalendarDays}
          label={cm(t, "yearlyOutgoing")}
          value={money(list.totals.annualOut)}
          hint={cm(t, "annualized")}
          href="/commitments?tab=annual"
        />
        <StatCard icon={ArrowDownLeft} label={cm(t, "monthlyIncome")} value={money(list.totals.monthlyIn)} tone={list.totals.monthlyIn ? "good" : "default"} />
        <StatCard
          icon={CalendarClock}
          label={cm(t, "commitmentsLabel")}
          value={list.total}
          hint={cm(t, "withPaymentNotRecorded", { count: list.items.filter((c) => c.overdue).length })}
        />
      </div>
      {outside.length > 0 && (
        <Pill icon={CircleAlert} tone="warn" href="/settings/currency">
          {cm(t, "notInTotals", {
            list: outside
              .map((u) => t("subscriptionsUi.detail.perMonth", { amount: formatMoney(u.monthly, u.currency) }))
              .join(uiLocale === "ar-PS" ? "، " : ", "),
          })}
        </Pill>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <OptionSelect
          size="sm"
          className="w-44"
          value={filters.status ?? NONE}
          onChange={(v) => update({ status: v })}
          options={statusOptions}
          placeholder={cm(t, "statusActivePaused")}
        />
        <OptionSelect
          size="sm"
          className="w-44"
          value={filters.kind ?? NONE}
          onChange={(v) => update({ kind: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.allKinds") },
            ...COMMITMENT_KINDS.map((kind) => ({ value: kind, label: t(COMMITMENT_KIND_MESSAGE_KEYS[kind]) })),
          ]}
          placeholder={t("planning.commitmentView.allKinds")}
        />
        <OptionSelect
          size="sm"
          className="w-48"
          value={filters.subscriptions ?? NONE}
          onChange={(v) => update({ subscriptions: v })}
          options={[
            { value: NONE, label: cm(t, "withoutSubscriptions") },
            { value: "include", label: cm(t, "includeSubscriptions") },
            { value: "only", label: cm(t, "onlySubscriptions") },
          ]}
          placeholder={cm(t, "withoutSubscriptions")}
        />
        <div className="relative ms-auto w-full sm:w-56">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            size="sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={cm(t, "searchPlaceholder")}
            aria-label={cm(t, "searchLabel")}
            className="ps-7"
          />
        </div>
      </div>

      {list.items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={filtered ? cm(t, "nothingMatches") : cm(t, "noCommitments")}
          description={filtered ? cm(t, "filteredDescription") : cm(t, "emptyDescription")}
          action={
            filtered ? (
              <Button size="sm" variant="outline" render={<Link href="/commitments?tab=all" />}>
                {cm(t, "clearFilters")}
              </Button>
            ) : canWrite ? (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus className="size-3.5" /> {cm(t, "addCommitment")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{cm(t, "colCommitment")}</th>
                <th className="text-end!">{cm(t, "colAmount")}</th>
                <th className="hidden md:table-cell">{cm(t, "colNextDue")}</th>
                <th className="hidden lg:table-cell">{cm(t, "colAccount")}</th>
                <th className="hidden sm:table-cell">{cm(t, "colStatus")}</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.items.map((c) => (
                <tr key={c.id} className={cn("cursor-pointer hover:bg-accent/40", c.overdue && "bg-red-500/5")} onClick={() => onOpen(c.id)}>
                  <td className="max-w-0 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <KindIcon kind={c.kind} direction={c.direction} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.kindLabel}
                          {c.payee ? ` · ${c.payee}` : ""}
                          {c.projectName ? ` · ${c.projectName}` : ""}
                        </p>
                        <p className="text-xs md:hidden">
                          <DueDate date={c.status === "active" ? (c.nextOccurrence?.dueDate ?? c.nextDueDate) : null} today={today} />
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    <div className={cn("font-medium tabular-nums", c.direction === "in" && "text-money-in")}>{money(c.amount, c.currency)}</div>
                    <div className="text-xs text-muted-foreground">{c.frequencyLabel}</div>
                  </td>
                  <td className="hidden px-3 py-2.5 md:table-cell">
                    {c.status === "active" ? (
                      <DueDate date={c.nextOccurrence?.dueDate ?? c.nextDueDate} today={today} />
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="hidden px-3 py-2.5 text-muted-foreground lg:table-cell">{c.accountName ?? "—"}</td>
                  <td className="hidden px-3 py-2.5 sm:table-cell">
                    <StatusBadge status={c.overdue ? "overdue" : c.status} label={c.overdue ? cm(t, "notRecorded") : undefined} />
                  </td>
                  <td className="px-2 py-2.5 text-end" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    {canWrite && (
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button aria-label={cm(t, "actionsFor", { name: c.name })} size="icon-xs" variant="ghost" />}>
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-40">
                          <DropdownMenuItem onClick={() => onOpen(c.id)}>{cm(t, "open")}</DropdownMenuItem>
                          {c.subscriptionId ? (
                            <DropdownMenuItem onClick={() => router.push(`/subscriptions/${c.subscriptionId}`)}>{cm(t, "openSubscription")}</DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => setEditing(c)}>{cm(t, "edit")}</DropdownMenuItem>
                          )}
                          {c.status === "active" && <DropdownMenuItem onClick={() => void act(c, "pause")}>{cm(t, "pause")}</DropdownMenuItem>}
                          {c.status !== "active" && <DropdownMenuItem onClick={() => void act(c, "resume")}>{cm(t, "resume")}</DropdownMenuItem>}
                          {c.status !== "ended" && <DropdownMenuItem onClick={() => void act(c, "end")}>{cm(t, "end")}</DropdownMenuItem>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CommitmentFormDialog open={creating} onOpenChange={setCreating} onSaved={onOpen} />
      <CommitmentFormDialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} commitment={editing} />
    </div>
  );
}

function AnnualTab({ data, filters, onOpen }: { data: AnnualCommitments; filters: Record<string, string>; onOpen: (id: string) => void }) {
  const { money } = useApp();
  const { t, locale: uiLocale } = useLocale();
  const { update } = useQueryNav();
  const maxKind = Math.max(1, ...data.byKind.map((k) => k.annualized));
  const maxCategory = Math.max(1, ...data.byCategory.map((c) => c.annualized));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="outline" aria-label={cm(t, "previousYear")} onClick={() => update({ year: String(data.year - 1) })}>
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </Button>
          <span className="min-w-16 text-center text-sm font-medium tabular-nums">{data.year}</span>
          <Button size="icon-sm" variant="outline" aria-label={cm(t, "nextYear")} onClick={() => update({ year: String(data.year + 1) })}>
            <ChevronRight className="size-4 rtl:rotate-180" />
          </Button>
        </div>
        <OptionSelect
          size="sm"
          className="w-44"
          value={filters.kind ?? NONE}
          onChange={(v) => update({ kind: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.allKinds") },
            ...COMMITMENT_KINDS.map((kind) => ({ value: kind, label: t(COMMITMENT_KIND_MESSAGE_KEYS[kind]) })),
          ]}
          placeholder={t("planning.commitmentView.allKinds")}
        />
        <OptionSelect
          size="sm"
          className="w-36"
          value={filters.direction ?? NONE}
          onChange={(v) => update({ direction: v })}
          options={[
            { value: NONE, label: t("planning.commitmentView.inOut") },
            { value: "out", label: t("planning.commitmentView.moneyOut") },
            { value: "in", label: t("planning.commitmentView.moneyIn") },
          ]}
          placeholder={cm(t, "inAndOut")}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={CalendarDays}
          label={cm(t, "totalAnnual")}
          value={money(data.totals.out.annualized)}
          hint={cm(t, "annualizedCount", { count: data.totals.out.count })}
        />
        <StatCard icon={CalendarClock} label={cm(t, "fallsDue", { year: data.year })} value={money(data.totals.out.inYear)} hint={cm(t, "actualDates")} />
        <StatCard icon={Wallet} label={cm(t, "monthlyEquivalent")} value={money(data.totals.out.monthlyEquivalent)} hint={cm(t, "setAside")} />
        <StatCard
          icon={ArrowDownLeft}
          label={cm(t, "expectedIncome")}
          value={money(data.totals.in.annualized)}
          hint={cm(t, "aMonth", { amount: money(data.totals.in.monthlyEquivalent) })}
          tone={data.totals.in.count ? "good" : "default"}
        />
      </div>
      {data.unconverted.length > 0 && (
        <Pill icon={CircleAlert} tone="warn" href="/settings/currency">
          {cm(t, "unconvertedCount", {
            count: data.unconverted.length,
            list: data.unconverted.map((u) => `${u.name} ${formatMoney(u.annualized, u.currency)}`).join(uiLocale === "ar-PS" ? "، " : ", "),
          })}
        </Pill>
      )}

      {data.items.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={cm(t, "nothingScheduled", { year: data.year })}
          description={cm(t, "scheduleDescription")}
          action={
            <Button size="sm" variant="outline" render={<Link href="/commitments?tab=all" />}>
              {cm(t, "addBillsSalary")}
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title={cm(t, "byKind")} hint={cm(t, "annualizedHint")}>
              <ul className="space-y-2.5">
                {data.byKind.map((k) => (
                  <li key={`${k.direction}:${k.kind}`}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate">
                        {k.kindLabel}
                        {k.direction === "in" && <span className="text-xs text-money-in"> · {cm(t, "income")}</span>}
                        <span className="text-xs text-muted-foreground"> · {k.count}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">{money(k.annualized)}</span>
                    </div>
                    <ProgressBar value={(k.annualized / maxKind) * 100} tone={k.direction === "in" ? "good" : "default"} className="mt-1" />
                    <div className="mt-0.5 flex justify-between text-[11px] text-muted-foreground tabular-nums">
                      <span>{t("subscriptionsUi.detail.perMonth", { amount: money(k.monthlyEquivalent) })}</span>
                      <span>{cm(t, "dueIn", { amount: money(k.inYear), year: data.year })}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
            <Section title={cm(t, "byCategory")} hint={cm(t, "annualizedHint")}>
              <ul className="space-y-2.5">
                {data.byCategory.map((c) => (
                  <li key={`${c.direction}:${c.categoryId ?? "none"}`}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate">
                        {c.categoryName ?? cm(t, "uncategorized")}
                        <span className="text-xs text-muted-foreground"> · {c.count}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">{money(c.annualized)}</span>
                    </div>
                    <ProgressBar value={(c.annualized / maxCategory) * 100} tone={c.direction === "in" ? "good" : "default"} className="mt-1" />
                    <div className="mt-0.5 text-end text-[11px] text-muted-foreground tabular-nums">
                      {t("subscriptionsUi.detail.perMonth", { amount: money(c.monthlyEquivalent) })}
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
          <Section title={cm(t, "everyCommitment")} hint={cm(t, "largestFirst")}>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                    <th>{cm(t, "name")}</th>
                    <th className="hidden sm:table-cell">{cm(t, "schedule")}</th>
                    <th className="text-end!">{cm(t, "aYear")}</th>
                    <th className="hidden text-end! md:table-cell">{cm(t, "perMonth")}</th>
                    <th className="hidden text-end! md:table-cell">{cm(t, "dueInYear", { year: data.year })}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.items.map((item) => (
                    <tr key={item.commitmentId} className="cursor-pointer hover:bg-accent/40" onClick={() => onOpen(item.commitmentId)}>
                      <td className="max-w-0 px-3 py-2">
                        <p className="truncate font-medium">{item.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.kindLabel}
                          {item.categoryName ? ` · ${item.categoryName}` : ""}
                        </p>
                      </td>
                      <td className="hidden px-3 py-2 text-muted-foreground sm:table-cell">
                        {money(item.amount, item.currency)} · {item.frequencyLabel}
                      </td>
                      <td className={cn("px-3 py-2 text-end font-medium tabular-nums", item.direction === "in" && "text-money-in")}>
                        {item.annualizedBase === null ? money(item.annualized, item.currency) : money(item.annualizedBase)}
                      </td>
                      <td className="hidden px-3 py-2 text-end tabular-nums md:table-cell">
                        {item.monthlyEquivalentBase === null ? money(item.monthlyEquivalent, item.currency) : money(item.monthlyEquivalentBase)}
                      </td>
                      <td className="hidden px-3 py-2 text-end tabular-nums md:table-cell">
                        {item.inYearBase === null ? money(item.inYear, item.currency) : money(item.inYearBase)}
                        <span className="text-xs text-muted-foreground"> ×{item.occurrencesInYear}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
