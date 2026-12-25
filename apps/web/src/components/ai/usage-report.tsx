"use client";

import { latinDigitsLocale } from "@financeos/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { ProgressBar } from "@/components/app/blocks";
import { BarsChart, SERIES } from "@/components/charts/charts";
import { SettingsCard } from "@/components/settings/settings-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AiUsageReportView } from "@/lib/api/types/ai";
import { formatMonth } from "@/lib/format-client";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { featureLabel } from "./insights-view";
import { captureDateTime, usd } from "./shared";

function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split("-").map(Number) as [number, number];
  const total = year * 12 + (m - 1) + by;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const STATUS_VARIANT: Record<string, "success" | "error" | "warning" | "secondary"> = {
  ok: "success",
  error: "error",
  refusal: "warning",
  budget: "secondary",
  disabled: "secondary",
};
const STATUS_LABELS: Partial<Record<string, MessageKey>> = {
  ok: "ai.usageReport.statusOk",
  error: "ai.usageReport.statusError",
  refusal: "ai.usageReport.statusRefusal",
  budget: "ai.usageReport.statusBudget",
  disabled: "ai.usageReport.statusDisabled",
};

/** Every model call this month: cost against the budget, by day, feature and model, and the latest calls. */
export function AiUsageReport({ usage, currentMonth }: { usage: AiUsageReportView; currentMonth: string }) {
  const { t, locale } = useLocale();
  const totals = usage.totals;
  const tokens = (value: number) =>
    new Intl.NumberFormat(latinDigitsLocale(locale), { notation: value >= 100_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);
  const budget = usage.budget;
  const isCurrent = usage.month === currentMonth;
  const daily = usage.daily.map((d) => ({ label: d.date, cost: d.costUsd, calls: d.calls }));

  return (
    <>
      <SettingsCard title={t("ai.usageReport.usage")} description={t("ai.usageReport.everyModelCallIsRecordedIncludingThe")}>
        <div className="flex items-center justify-between gap-2">
          <Button size="xs" variant="ghost" render={<Link href={`/settings/ai?month=${shiftMonth(usage.month, -1)}`} scroll={false} />}>
            <ChevronLeft className="size-3.5 rtl:rotate-180" /> {formatMonth(shiftMonth(usage.month, -1), locale, true)}
          </Button>
          <span className="text-sm font-medium">{formatMonth(usage.month, locale)}</span>
          <Button
            size="xs"
            variant="ghost"
            disabled={isCurrent}
            render={isCurrent ? undefined : <Link href={`/settings/ai?month=${shiftMonth(usage.month, 1)}`} scroll={false} />}
          >
            {formatMonth(shiftMonth(usage.month, 1), locale, true)} <ChevronRight className="size-3.5 rtl:rotate-180" />
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric
            label={t("ai.usageReport.spent")}
            value={usd(totals.costUsd, 2)}
            hint={budget.limitUsd === null ? t("ai.usageReport.noLimit") : t("ai.usageReport.ofAmount", { amount: usd(budget.limitUsd, 2) })}
          />
          <Metric
            label={t("ai.usageReport.modelCalls")}
            value={String(totals.providerCalls)}
            hint={
              totals.blocked ? t("ai.usageReport.skipped", { count: totals.blocked }) : t("ai.usageReport.failed", { count: totals.errors + totals.refusals })
            }
          />
          <Metric
            label={t("ai.usageReport.tokensInOut")}
            value={`${tokens(totals.inputTokens)} / ${tokens(totals.outputTokens)}`}
            hint={totals.cacheReadTokens ? t("ai.usageReport.countFromCache", { count: tokens(totals.cacheReadTokens) }) : t("ai.usageReport.noCacheHits")}
          />
          <Metric
            label={t("ai.usageReport.avgTime")}
            value={totals.avgLatencyMs === null ? "—" : t("ai.usageReport.secondsS", { seconds: (totals.avgLatencyMs / 1000).toFixed(1) })}
            hint={t("ai.usageReport.perCall")}
          />
        </div>

        {isCurrent && budget.limitUsd !== null && (
          <div className="space-y-1">
            <ProgressBar
              value={budget.percentUsed ?? 0}
              tone={(budget.percentUsed ?? 0) >= 90 ? "danger" : (budget.percentUsed ?? 0) >= 70 ? "warn" : "default"}
            />
            <p className="text-xs text-muted-foreground">{t("ai.usageReport.remaining", { amount: usd(budget.remainingUsd ?? 0, 2) })}</p>
          </div>
        )}

        {totals.calls > 0 ? (
          <BarsChart
            data={daily}
            series={[{ key: "cost", label: t("ai.usageReport.costUsd"), color: SERIES.primary }]}
            format={(value) => usd(value)}
            axisFormat={(value) => usd(value, 2)}
            tickFormat={(label) => String(Number(label.slice(8)))}
            labelFormat={(label) => label}
            height={160}
          />
        ) : (
          <p className="py-6 text-center text-xs text-muted-foreground">{t("ai.usageReport.noCalls", { month: formatMonth(usage.month, locale) })}</p>
        )}
      </SettingsCard>

      {totals.calls > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <SettingsCard title={t("ai.usageReport.byFeature")}>
            <Breakdown rows={usage.byFeature.map((r) => ({ key: r.feature, label: featureLabel(r.feature, t), calls: r.calls, cost: r.costUsd }))} />
          </SettingsCard>
          <SettingsCard title={t("ai.usageReport.byModel")}>
            <Breakdown
              rows={usage.byModel.map((r) => ({
                key: `${r.provider}:${r.model}`,
                label: r.model === "none" ? t("ai.usageReport.noModelSkipped") : r.model,
                calls: r.calls,
                cost: r.costUsd,
              }))}
            />
          </SettingsCard>
        </div>
      )}

      {usage.recent.length > 0 && (
        <SettingsCard title={t("ai.usageReport.latestCalls")}>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-xs">
              <thead className="text-muted-foreground">
                <tr className="[&>th]:px-1 [&>th]:pb-1.5 [&>th]:text-start [&>th]:font-medium">
                  <th>{t("ai.usageReport.when")}</th>
                  <th>{t("ai.usageReport.feature")}</th>
                  <th>{t("ai.usageReport.status")}</th>
                  <th className="text-end!">{t("ai.usageReport.tokens")}</th>
                  <th className="text-end!">{t("ai.usageReport.time")}</th>
                  <th className="text-end!">{t("ai.usageReport.cost")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {usage.recent.map((call) => {
                  const statusLabel = STATUS_LABELS[call.status];
                  return (
                    <tr key={call.id} className="[&>td]:px-1 [&>td]:py-1.5 align-top">
                      <td className="whitespace-nowrap text-muted-foreground">{captureDateTime(call.createdAt, locale)}</td>
                      <td>
                        {featureLabel(call.feature, t)}
                        {call.error && (
                          <span className="block max-w-56 truncate text-muted-foreground" title={call.error}>
                            {call.error}
                          </span>
                        )}
                      </td>
                      <td>
                        <Badge variant={STATUS_VARIANT[call.status] ?? "secondary"}>{statusLabel ? t(statusLabel) : call.status}</Badge>
                      </td>
                      <td className="text-end tabular-nums">
                        {tokens(call.inputTokens)} / {tokens(call.outputTokens)}
                      </td>
                      <td className="text-end tabular-nums">
                        {call.latencyMs === null ? "—" : t("ai.usageReport.secondsS", { seconds: (call.latencyMs / 1000).toFixed(1) })}
                      </td>
                      <td className="text-end tabular-nums">{usd(call.costUsd)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SettingsCard>
      )}
    </>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border px-3 py-2">
      <p className="truncate text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-base font-semibold tabular-nums">{value}</p>
      {hint && <p className="truncate text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Breakdown({ rows }: { rows: Array<{ key: string; label: string; calls: number; cost: number }> }) {
  const max = Math.max(...rows.map((r) => r.cost), 0);
  return (
    <ul className="space-y-2 text-sm">
      {rows.map((row) => (
        <li key={row.key} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{row.label}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {row.calls} · {usd(row.cost)}
            </span>
          </div>
          <ProgressBar value={max ? (row.cost / max) * 100 : 0} />
        </li>
      ))}
    </ul>
  );
}
