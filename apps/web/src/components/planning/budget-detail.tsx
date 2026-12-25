"use client";

import { formatDay, latinDigitsLocale } from "@financeos/core";
import { CalendarRange, ExternalLink, Gauge, Pencil, PiggyBank, Trash2, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Facts, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { BarsChart, SERIES } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { BudgetDetail } from "@/lib/api/types/planning";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { BudgetFormDialog } from "./budget-form";
import { BudgetFigures, scopeLabel } from "./budgets-view";
import { ConfirmDialog } from "./occurrence-history";
import { SegmentedTabs, toneForBudget, useQueryNav } from "./shared";

function periodLabel(
  from: string,
  to: string,
  period: string,
  dateLocale: string | undefined,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
) {
  if (period === "monthly")
    return new Intl.DateTimeFormat(latinDigitsLocale(dateLocale ?? "en-GB"), { month: "short", year: "2-digit", timeZone: "UTC" }).format(
      new Date(`${from}T00:00:00Z`),
    );
  if (period === "quarterly")
    return t("planningUi.budgetDetailScreen.quarter", { quarter: Math.floor((Number(from.slice(5, 7)) - 1) / 3) + 1, year: from.slice(2, 4) });
  if (period === "yearly")
    return from.slice(0, 7) === `${from.slice(0, 4)}-01`
      ? from.slice(0, 4)
      : t("planningUi.budgetDetailScreen.fiscalYear", { from: from.slice(2, 4), to: to.slice(2, 4) });
  return `${formatDay(from, "short", dateLocale)}–${to === "2999-12-31" ? t("planning.budget.now") : formatDay(to, "short", dateLocale)}`;
}

export function BudgetDetailView({ budget: b, periods }: { budget: BudgetDetail; periods: number }) {
  const { money, canWrite, locale, dateLocale } = useApp();
  const { t } = useLocale();
  const router = useRouter();
  const { update } = useQueryNav();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await clientApi(`/budgets/${b.id}`, { method: "DELETE" });
      toast.success(t("planning.budget.deleted"));
      invalidateApiCache("/budgets");
      router.push("/budgets");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const chart = b.history.map((h) => ({ label: periodLabel(h.from, h.to, b.period, dateLocale, t), budget: h.budget, actual: h.actual }));
  const tone = toneForBudget(b.metrics.status);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {scopeLabel(b, t)} · {t(`planning.budget.${b.period === "total" ? "total" : b.period}` as const)}
              </p>
              <p className={cn("mt-1 text-3xl font-semibold tabular-nums", tone === "danger" && "text-red-600 dark:text-red-400")}>{b.metrics.utilization}%</p>
              <p className="text-sm text-muted-foreground">
                {t("planning.budget.amountUsage", {
                  amount: money(b.amount),
                  from: formatDay(b.range.from, "short", dateLocale),
                  to: b.range.to === "2999-12-31" ? t("planning.budget.now") : formatDay(b.range.to, "short", dateLocale),
                })}
              </p>
            </div>
            <StatusBadge
              status={b.metrics.status === "on_track" ? "active" : b.metrics.status === "over" ? "overdue" : "renewal_due"}
              label={
                b.inEffect
                  ? t(`planning.budget.${b.metrics.status === "on_track" ? "onTrack" : b.metrics.status === "over" ? "overBudget" : b.metrics.status}` as const)
                  : t("planning.budget.notInEffect")
              }
            />
          </div>
          <BudgetFigures metrics={b.metrics} range={b.range} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" render={<Link href={b.drilldown.href} />}>
              <ExternalLink className="size-3.5" /> {t("planning.budget.transactions")}
            </Button>
            {canWrite && (
              <>
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" /> {t("planning.budget.editAction")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                  <Trash2 className="size-3.5" /> {t("planning.budget.deleteAction")}
                </Button>
              </>
            )}
          </div>
        </div>
        <Section title={t("planning.budget.details")}>
          <Facts
            items={[
              { label: t("planning.budget.coversLabel"), value: scopeLabel(b, t) },
              { label: t("planning.budget.period"), value: t(`planning.budget.${b.period === "total" ? "total" : b.period}` as const) },
              { label: t("planning.budget.budgetLabel"), value: <span className="tabular-nums">{money(b.amount)}</span> },
              { label: t("planning.budget.warnLabel"), value: `${b.alertThreshold}% · 100%` },
              { label: t("planning.budget.startsLabel"), value: formatDay(b.startDate, "medium", dateLocale) },
              { label: t("planning.budget.endsLabel"), value: b.endDate ? formatDay(b.endDate, "medium", dateLocale) : t("planning.budget.openEnded") },
              { label: t("planning.budget.status"), value: b.active ? t("planning.budget.active") : t("planning.budget.inactive") },
              b.categoryIds.length > 1
                ? {
                    label: t("planning.budget.categoriesCounted"),
                    value: t("planning.budget.subcategories", { name: b.categoryName ?? t("planning.budget.category"), count: b.categoryIds.length - 1 }),
                  }
                : false,
            ]}
          />
          {b.notes && <p className="whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-sm">{b.notes}</p>}
        </Section>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Wallet}
          label={t("planning.budget.spent")}
          value={money(b.metrics.actual)}
          hint={t("planning.budget.expensesLessRefunds")}
          href={b.drilldown.href}
        />
        <StatCard
          icon={PiggyBank}
          label={b.metrics.remaining < 0 ? t("planning.budget.overBy") : t("planning.budget.left")}
          value={money(Math.abs(b.metrics.remaining))}
          tone={b.metrics.remaining < 0 ? "danger" : "good"}
        />
        <StatCard
          icon={TrendingUp}
          label={t("planning.budget.projected")}
          value={b.metrics.projected !== null ? money(b.metrics.projected) : "—"}
          hint={b.metrics.projected !== null ? t("planning.budget.currentPace") : t("planning.budget.periodNotRunning")}
          tone={b.metrics.projected !== null && b.metrics.projected > b.amount ? "warn" : "default"}
        />
        <StatCard
          icon={CalendarRange}
          label={t("planning.budget.daysLeft")}
          value={b.metrics.daysLeft}
          hint={b.range.to === "2999-12-31" ? t("planning.budget.openEnded") : t("planning.budget.until", { date: formatDay(b.range.to, "short", dateLocale) })}
        />
      </div>

      <Section
        title={t("planning.budget.history")}
        hint={t("planning.budget.historyHint")}
        actions={
          b.period === "total" ? undefined : (
            <SegmentedTabs
              label={t("planning.budget.periods")}
              value={String(periods) as "6" | "12"}
              options={[
                { value: "6", label: "6" },
                { value: "12", label: "12" },
              ]}
              onChange={(v) => update({ periods: v === "6" ? null : v })}
            />
          )
        }
      >
        <BarsChart
          data={chart}
          series={[
            { key: "budget", label: t("planning.budget.budgetLabel"), color: SERIES.secondary },
            { key: "actual", label: t("planning.budget.spent"), color: SERIES.primary },
          ]}
          format={(v) => money(v)}
          axisFormat={(v) => formatMoney(v, b.currency, { locale, compact: true })}
          height={220}
          table={false}
        />
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{t("planning.budget.period")}</th>
                <th className="text-end!">{t("planning.budget.spent")}</th>
                <th className="hidden text-end! sm:table-cell">{t("planning.budget.budgetLabel")}</th>
                <th className="text-end!">{t("planning.budget.used")}</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[...b.history].reverse().map((h) => (
                <tr key={h.from}>
                  <td className="px-3 py-2">
                    {periodLabel(h.from, h.to, b.period, dateLocale, t)}
                    <span className="ms-1 hidden text-xs text-muted-foreground sm:inline">
                      {formatDay(h.from, "short", dateLocale)} – {h.to === "2999-12-31" ? t("planning.budget.now") : formatDay(h.to, "short", dateLocale)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-end tabular-nums">
                    <Link href={h.drilldown.href} className="hover:underline">
                      {money(h.actual)}
                    </Link>
                  </td>
                  <td className="hidden px-3 py-2 text-end text-muted-foreground tabular-nums sm:table-cell">{money(h.budget)}</td>
                  <td
                    className={cn(
                      "px-3 py-2 text-end tabular-nums",
                      h.status === "over" && "text-red-600 dark:text-red-400",
                      h.status === "warning" && "text-amber-600 dark:text-amber-400",
                    )}
                  >
                    {h.utilization}%
                  </td>
                  <td className="px-2 py-2 text-end">
                    <Gauge className={cn("size-3.5", h.status === "over" ? "text-red-500" : h.status === "warning" ? "text-amber-500" : "text-emerald-500")} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <BudgetFormDialog open={editing} onOpenChange={setEditing} budget={b} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("planning.budget.deleteTitle", { name: b.name })}
        description={t("planning.budget.deleteDescription")}
        confirmLabel={t("planning.budget.deleteConfirm")}
        busy={busy}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
