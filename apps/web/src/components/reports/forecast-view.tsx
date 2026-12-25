"use client";

import { formatMoney } from "@financeos/core";
import { AlertTriangle, CalendarClock, Info, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/components/app/app-context";
import { EmptyNote, Section, StatCard } from "@/components/app/blocks";
import { ForecastChart } from "@/components/charts/charts";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { serverCopy } from "@/lib/server-copy";
import type { Forecast } from "./types";

const KIND_KEYS: Record<string, MessageKey> = {
  commitment: "planningUi.forecastScreen.kindCommitment",
  receivable: "planningUi.forecastScreen.kindReceivable",
  payable: "planningUi.forecastScreen.kindPayable",
  payroll: "planningUi.forecastScreen.kindPayroll",
  subscription: "planningUi.forecastScreen.kindSubscription",
  income: "planningUi.forecastScreen.kindIncome",
};

export function ForecastView({ forecast }: { forecast: Forecast }) {
  const { money, workspace, locale, dateLocale } = useApp();
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const compact = (v: number) => formatMoney(v, workspace.baseCurrency, { locale, compact: true });

  const eventHref = (event: Forecast["events"][number]) =>
    event.kind === "receivable"
      ? "/wealth/receivables"
      : event.kind === "payable"
        ? "/wealth/liabilities?view=payables"
        : event.ref
          ? `/commitments?focus=${event.ref}`
          : "/commitments";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" className="flex items-center gap-1 rounded-lg bg-muted/50 p-1">
          {[30, 60, 90].map((days) => (
            <button
              key={days}
              type="button"
              role="tab"
              aria-selected={forecast.horizonDays === days}
              onClick={() => router.push(`${pathname}?days=${days}`, { scroll: false })}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs",
                forecast.horizonDays === days ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t("planningUi.forecastScreen.horizon", { days })}
            </button>
          ))}
        </div>
        <Badge variant="warning">{t("planningUi.forecastScreen.estimate")}</Badge>
      </div>

      {forecast.belowThreshold && (
        <p className="flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          <AlertTriangle className="size-4" />
          {forecast.threshold
            ? t("planningUi.forecastScreen.belowFloor", {
                amount: money(forecast.lowest.balance),
                date: formatDay(forecast.lowest.date, "medium", dateLocale),
                floor: money(forecast.threshold),
              })
            : t("planningUi.forecastScreen.belowNoFloor", {
                amount: money(forecast.lowest.balance),
                date: formatDay(forecast.lowest.date, "medium", dateLocale),
              })}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Wallet}
          label={t("planningUi.forecastScreen.cashToday")}
          value={compact(forecast.startBalance)}
          hint={t("planningUi.forecastScreen.cashTodayHint")}
          href="/accounts"
        />
        <StatCard
          icon={forecast.endBalance >= forecast.startBalance ? TrendingUp : TrendingDown}
          label={t("planningUi.forecastScreen.inDaysEstimate", { days: forecast.horizonDays })}
          value={compact(forecast.endBalance)}
          hint={t("planningUi.forecastScreen.changeLabel", {
            amount: money(forecast.endBalance - forecast.startBalance, undefined, { signed: true, compact: true }),
          })}
        />
        <StatCard
          icon={AlertTriangle}
          label={t("planningUi.forecastScreen.lowestPoint")}
          value={compact(forecast.lowest.balance)}
          hint={formatDay(forecast.lowest.date, "medium", dateLocale)}
          tone={forecast.belowThreshold ? "danger" : "default"}
        />
        <StatCard
          icon={CalendarClock}
          label={t("planningUi.forecastScreen.scheduledOut")}
          value={compact(forecast.scheduledOut)}
          hint={t("planningUi.forecastScreen.scheduledIn", { amount: compact(forecast.scheduledIn) })}
          href="/commitments"
        />
      </div>

      <Section title={t("planningUi.forecastScreen.projectedCash")} hint={t("planningUi.forecastScreen.projectedHint")}>
        <ForecastChart
          data={forecast.days.map((d) => ({ label: d.date, balance: d.balance, low: d.low, high: d.high }))}
          format={(v) => money(v)}
          axisFormat={compact}
          tickFormat={(label) => formatDay(label, "short", dateLocale)}
          labelFormat={(label) => formatDay(label, "long", dateLocale)}
          threshold={forecast.threshold ? { value: forecast.threshold, label: t("planningUi.forecastScreen.cashFloor") } : null}
        />
      </Section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title={t("planningUi.forecastScreen.whatIsScheduled")} hint={t("planningUi.forecastScreen.scheduledHint")}>
          {forecast.events.length ? (
            <ul className="divide-y divide-border">
              {forecast.events.map((event) => (
                <li key={`${event.date}-${event.kind}-${event.ref ?? event.label}-${event.amount}`}>
                  <Link href={eventHref(event)} className="flex items-center gap-3 py-2 hover:opacity-80">
                    <span className="w-16 shrink-0 text-xs tabular-nums text-muted-foreground">{formatDay(event.date, "short", dateLocale)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{event.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {t("planningUi.forecastScreen.eventMeta", {
                          kind: KIND_KEYS[event.kind] ? t(KIND_KEYS[event.kind] as MessageKey) : event.kind,
                          certainty: t(
                            event.certainty === "confirmed" ? "planningUi.forecastScreen.certaintyConfirmed" : "planningUi.forecastScreen.certaintyExpected",
                          ),
                        })}
                      </span>
                    </span>
                    <span className={cn("shrink-0 text-sm tabular-nums", event.amount > 0 && "text-money-in")}>
                      {money(event.amount, undefined, { signed: true })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>{t("planningUi.forecastScreen.nothingScheduled")}</EmptyNote>
          )}
        </Section>
        <div className="space-y-4">
          <Section title={t("planningUi.forecastScreen.windows")}>
            <ul className="divide-y divide-border text-sm">
              {forecast.windows.map((w) => (
                <li key={w.days} className="flex items-center justify-between py-2">
                  <span>{t("planningUi.forecastScreen.horizon", { days: w.days })}</span>
                  <span className="text-end tabular-nums">
                    {money(w.endBalance)}
                    <span className="block text-[11px] text-muted-foreground">
                      {t("planningUi.forecastScreen.range", { low: compact(w.low), high: compact(w.high) })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Section>
          <Section title={t("planningUi.forecastScreen.howEstimated")}>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              {forecast.assumptions.map((line) => (
                <li key={line} className="flex gap-2">
                  <Info className="mt-0.5 size-3 shrink-0" />
                  {serverCopy(line, dateLocale === "ar-PS" ? "ar-PS" : "en")}
                </li>
              ))}
              <li className="flex gap-2">
                <Info className="mt-0.5 size-3 shrink-0" />
                {t("planningUi.forecastScreen.typicalSpend", { amount: money(Math.round(forecast.discretionaryOut / Math.max(1, forecast.horizonDays))) })}
              </li>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
