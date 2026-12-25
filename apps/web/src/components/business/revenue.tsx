"use client";

import { FREQUENCIES, formatDay, latinDigitsLocale, TRANSACTION_SOURCES } from "@financeos/core";
import { ArrowDownLeft, CalendarRange, Receipt, Repeat, Undo2 } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/components/app/app-context";
import { Delta, EmptyNote, EmptyState, ProgressBar, Section, StatCard } from "@/components/app/blocks";
import { openAddTransaction } from "@/components/app/global-actions";
import { BarsChart, SERIES } from "@/components/charts/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Drill, RevenueAnalytics } from "@/lib/api/types/business";
import { formatMoney } from "@/lib/format";
import { formatMonth } from "@/lib/format-client";
import { useLocale } from "@/lib/locale-context";
import { drillHref } from "./drill";
import { RangeSelect } from "./range-select";

type ShareRow = {
  key: string;
  name: string;
  hint?: string;
  amount: number;
  share: number | null;
  drill: Drill;
};

function ShareList({ rows, empty }: { rows: ShareRow[]; empty: string }) {
  const { money } = useApp();
  const { locale } = useLocale();
  const percent = new Intl.NumberFormat(latinDigitsLocale(locale), { style: "percent", maximumFractionDigits: 1 });
  if (!rows.length) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ul className="space-y-1">
      {rows.map((row) => (
        <li key={row.key}>
          <Link href={drillHref(row.drill)} className="block rounded-lg px-2 py-1.5 hover:bg-accent/60">
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-sm">
                <bdi>{row.name}</bdi>
                {row.hint && <span className="ms-1 text-xs text-muted-foreground">{row.hint}</span>}
              </span>
              <span className="shrink-0 text-sm tabular-nums">{money(row.amount)}</span>
            </span>
            <span className="mt-1 flex items-center gap-2">
              <ProgressBar value={Math.max(0, row.share ?? 0)} className="h-1" />
              <span className="w-12 shrink-0 text-end text-[11px] text-muted-foreground tabular-nums">
                {row.share === null ? "—" : percent.format(row.share / 100)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RevenueView({ data, preset }: { data: RevenueAnalytics; preset: string }) {
  const { money, isBusiness, locale: numberLocale, dateLocale } = useApp();
  const { t, locale } = useLocale();
  const number = new Intl.NumberFormat(latinDigitsLocale(locale));
  const shortMonth = new Intl.DateTimeFormat(latinDigitsLocale(locale), { month: "short", timeZone: "UTC" });
  const day = (value: string) => formatDay(value, "short", dateLocale);
  const sourceLabel = (value: string, fallback: string) => {
    const source = TRANSACTION_SOURCES.find((source) => source === value);
    return source ? t(`business.revenue.sources.${source}`) : fallback;
  };
  const frequencyLabel = (value: string) => {
    const frequency = FREQUENCIES.find((frequency) => frequency === value);
    return frequency ? t(`planning.schedule.${frequency}`) : value.replace(/_/g, "-");
  };
  const { totals } = data;
  const compact = (v: number) => formatMoney(v, data.currency, { locale: numberLocale, compact: true });
  const hasRevenue = totals.gross !== 0 || totals.refunds !== 0 || totals.previous !== 0;

  return (
    <div className="space-y-4">
      <RangeSelect preset={preset} fallback="last_12_months" range={data.range} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={ArrowDownLeft}
          label={t("business.projects.revenue")}
          value={money(totals.revenue)}
          hint={<Delta value={totals.changePercent} />}
          tone="good"
          href={drillHref(totals.drill)}
        />
        <StatCard
          icon={Receipt}
          label={t("business.revenue.gross")}
          value={money(totals.gross)}
          hint={t("business.revenue.payments", { count: number.format(totals.transactionCount) })}
          href={drillHref(totals.drill)}
        />
        <StatCard icon={Undo2} label={t("business.revenue.refunded")} value={money(totals.refunds)} hint={t("business.revenue.refundHint")} />
        <StatCard
          icon={CalendarRange}
          label={t("business.revenue.previous")}
          value={money(totals.previous)}
          hint={t("business.revenue.previousHint", {
            from: day(data.previousRange.from),
            to: day(data.previousRange.to),
            change: money(totals.change, undefined, { signed: true }),
          })}
          href={drillHref(totals.previousDrill)}
        />
      </div>

      {!hasRevenue ? (
        <EmptyState
          icon={ArrowDownLeft}
          title={t("business.revenue.emptyTitle")}
          description={isBusiness ? t("business.revenue.businessEmpty") : t("business.revenue.personalEmpty")}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={() => openAddTransaction("income")}>
                {t("business.revenue.recordIncome")}
              </Button>
              {isBusiness && (
                <Button size="sm" variant="outline" render={<Link href="/integrations" />}>
                  {t("business.revenue.connectApp")}
                </Button>
              )}
            </div>
          }
        />
      ) : (
        <>
          <Section title={t("business.revenue.byMonth")} hint={t("business.revenue.byMonthHint")}>
            <BarsChart
              data={data.byMonth.map((m) => ({
                label: m.month,
                revenue: m.amount,
              }))}
              series={[{ key: "revenue", label: t("business.projects.revenue"), color: SERIES.primary }]}
              format={(v) => money(v)}
              axisFormat={compact}
              tickFormat={(label) => shortMonth.format(new Date(`${label}-01T00:00:00Z`))}
              labelFormat={(label) => formatMonth(label, dateLocale)}
            />
          </Section>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title={t("business.revenue.byCustomer")}>
              <ShareList
                rows={data.byCustomer.map((r) => ({
                  key: r.counterpartyId ?? "none",
                  name: r.counterpartyId === null && r.name === "No customer" ? t("business.revenue.noCustomer") : r.name,
                  hint: t("business.revenue.customerCount", { count: number.format(r.count) }),
                  amount: r.amount,
                  share: r.share,
                  drill: r.drill,
                }))}
                empty={t("business.revenue.noCustomers")}
              />
            </Section>
            <Section title={t("business.revenue.byProject")}>
              <ShareList
                rows={data.byProject.map((r) => ({
                  key: r.projectId ?? "none",
                  name: r.projectId === null ? t("shell.form.noProject") : r.name,
                  amount: r.amount,
                  share: r.share,
                  drill: r.drill,
                }))}
                empty={t("business.revenue.noProjects")}
              />
            </Section>
            <Section title={t("business.revenue.bySource")} hint={t("business.revenue.sourceHint")}>
              <ShareList
                rows={data.bySource.map((r) => ({
                  key: `${r.source}-${r.connectionId ?? ""}`,
                  name: r.connectionId ? r.label : sourceLabel(r.source, r.label),
                  hint: r.connectionId ? sourceLabel(r.source, r.source) : undefined,
                  amount: r.amount,
                  share: r.share,
                  drill: r.drill,
                }))}
                empty={t("business.revenue.nothing")}
              />
            </Section>
            <Section title={t("business.revenue.byCategory")}>
              <ShareList
                rows={data.byCategory.map((r) => ({
                  key: r.categoryId ?? "none",
                  name: r.categoryId === null ? t("shell.form.uncategorized") : r.name,
                  amount: r.amount,
                  share: r.share,
                  drill: r.drill,
                }))}
                empty={t("business.revenue.nothing")}
              />
            </Section>
          </div>
        </>
      )}

      <section className="space-y-3 rounded-xl border border-dashed border-border p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{t("business.revenue.expected")}</Badge>
          <h2 className="text-sm font-semibold">{t("business.revenue.recurring")}</h2>
          <span className="text-xs text-muted-foreground">{t("business.revenue.recurringHint")}</span>
        </div>
        {data.expectedRecurring.items.length ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <p className="text-2xl font-semibold tabular-nums">{t("business.revenue.monthly", { amount: money(data.expectedRecurring.monthly) })}</p>
              <p className="text-sm text-muted-foreground tabular-nums">{t("business.revenue.annual", { amount: money(data.expectedRecurring.annualized) })}</p>
            </div>
            <ul className="divide-y divide-border">
              {data.expectedRecurring.items.map((item) => (
                <li key={item.commitmentId} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span dir="auto" className="block truncate text-sm">
                      {item.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {money(item.amount, item.currency)} {frequencyLabel(item.frequency)}
                      {item.nextDueDate ? t("business.revenue.next", { date: day(item.nextDueDate) }) : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">
                    {item.baseMonthly === null ? (
                      <span className="text-xs text-amber-600 dark:text-amber-400">{t("business.revenue.noRate")}</span>
                    ) : (
                      t("business.projects.perMonth", { amount: money(item.baseMonthly) })
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Repeat className="size-4" />
            {t("business.revenue.recurringEmpty")}
            <Link href={drillHref(data.expectedRecurring.drill)} className="shrink-0 text-xs font-medium text-foreground hover:underline underline-offset-4">
              {t("business.revenue.commitments")}
            </Link>
          </p>
        )}
      </section>
    </div>
  );
}
