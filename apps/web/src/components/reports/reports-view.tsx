"use client";

import { formatMoney } from "@financeos/core";
import { ArrowDownLeft, ArrowUpRight, FileText, Loader2, PiggyBank, Sparkles, TrendingUp } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { CategoryTile, Delta, EmptyNote, EmptyState, ProgressBar, Section, StatCard } from "@/components/app/blocks";
import { BarsChart, SERIES, TrendChart } from "@/components/charts/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clientApi, errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { formatDay, timeAgo } from "@/lib/format";
import { formatMonth } from "@/lib/format-client";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import type { CashFlow, CashFlowPoint, CategoryShare, Compare, Merchant, MonthPoint, ReportSummary } from "./types";

export const TABS = [
  { value: "summary", label: "planningUi.reportsScreen.tabSummary" },
  { value: "cash-flow", label: "planningUi.reportsScreen.tabCashFlow" },
  { value: "saved", label: "planningUi.reportsScreen.tabSaved" },
] as const;

export const PERIODS = [
  { value: "this_month", label: "planningUi.reportsScreen.periodThisMonth" },
  { value: "last_month", label: "planningUi.reportsScreen.periodLastMonth" },
  { value: "this_quarter", label: "planningUi.reportsScreen.periodThisQuarter" },
  { value: "last_quarter", label: "planningUi.reportsScreen.periodLastQuarter" },
  { value: "this_year", label: "planningUi.reportsScreen.periodThisYear" },
  { value: "last_12_months", label: "planningUi.reportsScreen.periodLast12Months" },
] as const;

function useNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    router.push(`${pathname}?${next}`, { scroll: false });
  };
}

export function ReportsTabs({ tab, period }: { tab: string; period: string }) {
  const nav = useNav();
  const { t } = useLocale();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="tablist" className="flex items-center gap-1 rounded-lg bg-muted/50 p-1">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            onClick={() => nav({ tab: item.value })}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs transition-colors",
              tab === item.value ? "bg-background font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      {tab !== "saved" && (
        <Select value={period} onValueChange={(v) => typeof v === "string" && nav({ period: v })}>
          <SelectTrigger size="sm" className="w-44">
            <SelectValue>{t(PERIODS.find((p) => p.value === period)?.label ?? "planningUi.reportsScreen.periodThisMonth")}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {t(p.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <GenerateReportButton />
    </div>
  );
}

export function GenerateReportButton() {
  const router = useRouter();
  const { t } = useLocale();
  const [busy, setBusy] = useState<string | null>(null);
  const generate = async (kind: "weekly" | "monthly" | "quarterly") => {
    setBusy(kind);
    try {
      const report = await clientApi<{ id: string }>("/reports", { method: "POST", body: { kind, withNarrative: true } });
      router.push(`/reports/${report.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="ms-auto flex gap-1.5">
      {(["weekly", "monthly", "quarterly"] as const).map((kind) => (
        <Button key={kind} size="sm" variant={kind === "monthly" ? "default" : "outline"} disabled={Boolean(busy)} onClick={() => void generate(kind)}>
          {busy === kind ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
          {kind === "weekly"
            ? t("planningUi.reportsScreen.weeklyBrief")
            : kind === "monthly"
              ? t("planningUi.reportsScreen.monthlyReport")
              : t("planningUi.reportsScreen.quarterlyReview")}
        </Button>
      ))}
    </div>
  );
}

export function SummaryView({
  compare,
  categories,
  incomeCategories,
  merchants,
  monthly,
}: {
  compare: Compare;
  categories: CategoryShare[];
  incomeCategories: CategoryShare[];
  merchants: Merchant[];
  monthly: MonthPoint[];
}) {
  const { money, isBusiness, locale, workspace } = useApp();
  const { t } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const compact = (v: number) => formatMoney(v, workspace.baseCurrency, { locale, compact: true });
  const { current } = compare;
  const range = compare.range;
  const q = `from=${range.from}&to=${range.to}`;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t("planningUi.reportsScreen.comparedWith", {
          from: formatDay(range.from, "medium", dateLocale),
          to: formatDay(range.to, "medium", dateLocale),
          previousFrom: formatDay(compare.previousRange.from, "medium", dateLocale),
          previousTo: formatDay(compare.previousRange.to, "medium", dateLocale),
        })}
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={ArrowDownLeft}
          label={isBusiness ? t("planningUi.reportsScreen.revenue") : t("planningUi.reportsScreen.income")}
          value={money(current.income)}
          hint={<Delta value={compare.incomeChangePct} />}
          href={`/transactions?${q}&type=income`}
        />
        <StatCard
          icon={ArrowUpRight}
          label={t("planningUi.reportsScreen.spending")}
          value={money(current.expenses)}
          hint={<Delta value={compare.expenseChangePct} goodWhen="down" />}
          href={`/transactions?${q}&type=expense,refund`}
        />
        <StatCard
          icon={TrendingUp}
          label={t("planningUi.reportsScreen.net")}
          value={money(current.net, undefined, { signed: true })}
          hint={<Delta value={compare.netChangePct} />}
          tone={current.net < 0 ? "danger" : "good"}
        />
        <StatCard
          icon={PiggyBank}
          label={isBusiness ? t("planningUi.reportsScreen.netMargin") : t("planningUi.reportsScreen.savingsRate")}
          value={current.rate === null ? "—" : `${current.rate}%`}
          hint={t("planningUi.reportsScreen.previous", { value: compare.previous.rate === null ? "—" : `${compare.previous.rate}%` })}
        />
      </div>
      <Section
        title={isBusiness ? t("planningUi.reportsScreen.revenueByMonth") : t("planningUi.reportsScreen.incomeByMonth")}
        hint={t("planningUi.reportsScreen.last12Months")}
      >
        <BarsChart
          data={monthly.map((m) => ({ label: m.month, income: m.income, expenses: m.expenses }))}
          series={[
            { key: "income", label: isBusiness ? t("planningUi.reportsScreen.revenue") : t("planningUi.reportsScreen.income"), color: SERIES.primary },
            { key: "expenses", label: isBusiness ? t("planningUi.reportsScreen.costs") : t("planningUi.reportsScreen.spending"), color: SERIES.secondary },
          ]}
          format={(v) => money(v)}
          axisFormat={compact}
          tickFormat={(label) => formatMonth(label, dateLocale, true).split(" ")[0] ?? label}
          labelFormat={(label) => formatMonth(label, dateLocale)}
        />
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={t("planningUi.reportsScreen.spendingByCategory")} hint={t("planningUi.reportsScreen.subcategoriesRollUp")}>
          <ShareList rows={categories} />
        </Section>
        <div className="space-y-4">
          <Section title={isBusiness ? t("planningUi.reportsScreen.revenueByCategory") : t("planningUi.reportsScreen.incomeByCategory")}>
            <ShareList rows={incomeCategories} />
          </Section>
          <Section title={t("planningUi.reportsScreen.whereItWent")} hint={t("planningUi.reportsScreen.topMerchants")}>
            {merchants.length ? (
              <ul className="divide-y divide-border">
                {merchants.map((m) => (
                  <li key={m.name}>
                    <Link href={m.href} className="flex items-center justify-between gap-3 py-2 hover:opacity-80">
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{m.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {m.count === 1 ? t("planningUi.reportsScreen.paymentsOne") : t("planningUi.reportsScreen.paymentsMany", { count: m.count })}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm tabular-nums">{money(m.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyNote>{t("planningUi.reportsScreen.noPayments")}</EmptyNote>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

function ShareList({ rows }: { rows: CategoryShare[] }) {
  const { money } = useApp();
  const { t } = useLocale();
  if (!rows.length) return <EmptyNote>{t("planningUi.reportsScreen.nothingRecorded")}</EmptyNote>;
  return (
    <ul className="space-y-1">
      {rows.map((row) => (
        <li key={row.categoryId ?? "none"}>
          <Link href={row.href} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-accent/60">
            <CategoryTile icon={row.icon} color={row.color} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm">{row.name}</span>
                <span className="shrink-0 text-sm tabular-nums">{money(row.amount)}</span>
              </span>
              <span className="mt-1 flex items-center gap-2">
                <ProgressBar value={row.share} className="h-1" />
                <span className="w-16 shrink-0 text-end text-[11px] text-muted-foreground tabular-nums">{row.share}%</span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CashFlowView({ flow, series }: { flow: CashFlow; series: CashFlowPoint[] }) {
  const { money, workspace, locale } = useApp();
  const { t } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const compact = (v: number) => formatMoney(v, workspace.baseCurrency, { locale, compact: true });
  const s = flow.statement;
  const q = `from=${flow.range.from}&to=${flow.range.to}`;
  const allRows: Array<{ label: MessageKey; value: number; href?: string; muted?: boolean }> = [
    { label: "planningUi.reportsScreen.openingCash", value: s.opening, muted: true },
    { label: "planningUi.reportsScreen.rowIncome", value: s.income, href: `/transactions?${q}&type=income` },
    { label: "planningUi.reportsScreen.rowExpenses", value: -s.expenses, href: `/transactions?${q}&type=expense` },
    { label: "planningUi.reportsScreen.rowRefunds", value: s.refunds, href: `/transactions?${q}&type=refund` },
    { label: "planningUi.reportsScreen.rowDebtPayments", value: -s.debtPayments, href: `/transactions?${q}&type=debt_payment` },
    { label: "planningUi.reportsScreen.rowCollections", value: s.collections, href: `/transactions?${q}&type=debt_payment` },
    { label: "planningUi.reportsScreen.rowBorrowed", value: s.borrowing, href: `/transactions?${q}&type=loan` },
    { label: "planningUi.reportsScreen.rowLent", value: -s.lending, href: `/transactions?${q}&type=loan` },
    { label: "planningUi.reportsScreen.rowInvesting", value: s.investing, href: `/transactions?${q}&type=investment,asset_purchase` },
    { label: "planningUi.reportsScreen.rowEquity", value: s.equity, href: `/transactions?${q}&type=equity` },
    { label: "planningUi.reportsScreen.rowTransfers", value: s.transfersIn - s.transfersOut, href: `/transactions?${q}&type=transfer` },
    { label: "planningUi.reportsScreen.rowAdjustments", value: s.adjustments, href: `/transactions?${q}&type=adjustment` },
  ];
  const rows = allRows.filter((row) => row.muted || row.value !== 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Section
          title={t("planningUi.reportsScreen.cashFlowStatement")}
          hint={t("planningUi.reportsScreen.cashHint", {
            from: formatDay(flow.range.from, "medium", dateLocale),
            to: formatDay(flow.range.to, "medium", dateLocale),
            status: t("planningUi.reportsScreen.actual"),
            accounts:
              flow.accounts.length === 1
                ? t("planningUi.reportsScreen.cashAccountOne")
                : t("planningUi.reportsScreen.cashAccountMany", { count: flow.accounts.length }),
          })}
        >
          <table className="w-full text-sm">
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.label}>
                  <td className={cn("py-1.5", row.muted && "text-muted-foreground")}>
                    {row.href ? (
                      <Link href={row.href} className="hover:underline underline-offset-4">
                        {t(row.label)}
                      </Link>
                    ) : (
                      t(row.label)
                    )}
                  </td>
                  <td className={cn("py-1.5 text-end tabular-nums", row.value > 0 && !row.muted && "text-money-in")}>
                    {money(row.value, undefined, { signed: !row.muted })}
                  </td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="py-2">{t("planningUi.reportsScreen.closingCash")}</td>
                <td className="py-2 text-end tabular-nums">{money(s.closing)}</td>
              </tr>
            </tbody>
          </table>
          {flow.fxDifference !== 0 && (
            <p className="text-xs text-muted-foreground">
              {t("planningUi.reportsScreen.fxDifference", { amount: money(flow.fxDifference, undefined, { signed: true }) })}
            </p>
          )}
          {flow.unconvertedAccounts > 0 && (
            <p className="text-xs text-amber-600">
              {flow.unconvertedAccounts === 1
                ? t("planningUi.reportsScreen.unconvertedOne")
                : t("planningUi.reportsScreen.unconvertedMany", { count: flow.unconvertedAccounts })}
            </p>
          )}
        </Section>
        <div className="space-y-4">
          <Section title={t("planningUi.reportsScreen.moneyInOut")} hint={t("planningUi.reportsScreen.moneyInOutHint")}>
            <BarsChart
              data={series.map((p) => ({ label: p.month, moneyIn: p.moneyIn, moneyOut: p.moneyOut }))}
              series={[
                { key: "moneyIn", label: t("planningUi.reportsScreen.moneyIn"), color: SERIES.primary },
                { key: "moneyOut", label: t("planningUi.reportsScreen.moneyOut"), color: SERIES.secondary },
              ]}
              format={(v) => money(v)}
              axisFormat={compact}
              tickFormat={(label) => formatMonth(label, dateLocale, true).split(" ")[0] ?? label}
              labelFormat={(label) => formatMonth(label, dateLocale)}
              height={180}
            />
          </Section>
          <Section title={t("planningUi.reportsScreen.cashAtMonthEnd")}>
            <TrendChart
              data={series.map((p) => ({ label: p.month, closing: p.closing }))}
              series={[{ key: "closing", label: t("planningUi.reportsScreen.closingCash"), color: SERIES.primary }]}
              format={(v) => money(v)}
              axisFormat={compact}
              tickFormat={(label) => formatMonth(label, dateLocale, true).split(" ")[0] ?? label}
              labelFormat={(label) => formatMonth(label, dateLocale)}
              height={160}
            />
          </Section>
        </div>
      </div>
    </div>
  );
}

export function SavedReports({ reports }: { reports: ReportSummary[] }) {
  const { locale } = useApp();
  const { t } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  if (!reports.length) {
    return (
      <EmptyState
        icon={FileText}
        title={t("planningUi.reportsScreen.noReportsTitle")}
        description={t("planningUi.reportsScreen.noReportsDescription")}
        action={<GenerateReportButton />}
      />
    );
  }
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {reports.map((report) => (
        <li key={report.id}>
          <Link href={`/reports/${report.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-accent/40">
            <FileText className="size-4 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{report.title}</span>
              <span className="text-xs text-muted-foreground">
                {formatDay(report.periodStart, "medium", dateLocale)} – {formatDay(report.periodEnd, "medium", dateLocale)} ·{" "}
                {t("planningUi.reportsScreen.generated", { when: timeAgo(report.createdAt, locale) })}
              </span>
            </span>
            <Badge variant={report.narrativeSource === "ai" ? "info" : "outline"}>
              {report.narrativeSource === "ai" ? t("planningUi.reportsScreen.aiSummary") : t("planningUi.reportsScreen.template")}
            </Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}
