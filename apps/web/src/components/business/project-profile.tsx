"use client";

import { FREQUENCIES, formatDay, latinDigitsLocale } from "@financeos/core";
import { ArrowDownLeft, ArrowUpRight, CircleAlert, Flame, HandCoins, Hourglass, Landmark, Pencil, PiggyBank, Receipt, Repeat, TrendingUp } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyNote, ProgressBar, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { BarsChart, SERIES } from "@/components/charts/charts";
import { monthTick } from "@/components/reports/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ParamTabs } from "@/components/wealth/shared";
import type { Project } from "@/lib/api/types";
import type { EmployeeList, ProjectProfile, RecurringSummary } from "@/lib/api/types/business";
import { cn } from "@/lib/cn";
import { formatMoney, percentText } from "@/lib/format";
import { formatMonth } from "@/lib/format-client";
import { useLocale } from "@/lib/locale-context";
import { drillHref, groupDrillHref } from "./drill";
import { ProjectPayroll } from "./payroll";
import { ProjectFormDialog } from "./projects";
import { RangeSelect } from "./range-select";
import { categoryName, costGroupLabel, payeeName, projectNote } from "./server-text";

/** A labelled band that says whether the numbers under it happened or are expected. */
function Band({ kind, title, hint, children }: { kind: "actual" | "estimated"; title: string; hint: string; children: ReactNode }) {
  const { t } = useLocale();
  return (
    <section className={cn("space-y-3 rounded-xl p-3 sm:p-4", kind === "estimated" ? "border border-dashed border-border" : "bg-muted/30")}>
      <div className="flex flex-wrap items-center gap-2 px-1">
        <Badge variant={kind === "actual" ? "success" : "info"}>{kind === "actual" ? t("businessUi.profile.actual") : t("businessUi.profile.estimated")}</Badge>
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      {children}
    </section>
  );
}

function RecurringList({ summary, empty }: { summary: RecurringSummary; empty: string }) {
  const { money } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const frequencyLabel = (value: string) => {
    const frequency = FREQUENCIES.find((frequency) => frequency === value);
    return frequency ? t(`planning.schedule.${frequency}`) : value.replace(/_/g, "-");
  };
  if (!summary.items.length) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ul className="divide-y divide-border">
      {summary.items.map((item) => (
        <li key={item.commitmentId} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0">
            <span className="block truncate text-sm">{item.name}</span>
            <span className="block text-xs text-muted-foreground">
              {money(item.amount, item.currency)} {frequencyLabel(item.frequency)}
              {item.nextDueDate ? ` · ${t("businessUi.profile.nextDate", { date: formatDay(item.nextDueDate, "short", dateLocale) })}` : ""}
            </span>
          </span>
          <span className="shrink-0 text-end text-sm tabular-nums">
            {item.baseMonthly === null ? (
              <span className="text-xs text-amber-600 dark:text-amber-400">{t("businessUi.profile.noRate")}</span>
            ) : (
              t("business.projects.perMonth", { amount: money(item.baseMonthly) })
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export type ProjectTab = "overview" | "revenue" | "cost" | "payroll";

type Actual = ProjectProfile["actual"];

/** Categories with their amount and share, each opening the transactions behind it. */
function CategoryList({ rows, tone, empty }: { rows: Actual["revenueByCategory"]; tone?: "good"; empty: string }) {
  const { money } = useApp();
  const { t } = useLocale();
  if (!rows.length) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ul className="space-y-1">
      {rows.map((c) => (
        <li key={c.categoryId ?? "none"}>
          <Link href={drillHref(c.drill)} className="block rounded-lg px-2 py-1.5 hover:bg-accent/60">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm">{categoryName(c, t)}</span>
              <span className={cn("shrink-0 text-sm tabular-nums", tone === "good" && "text-money-in")}>{money(c.amount)}</span>
            </span>
            <span className="mt-1 flex items-center gap-2">
              <ProgressBar value={c.share ?? 0} className="h-1" />
              <span className="w-12 shrink-0 text-end text-[11px] text-muted-foreground tabular-nums">{percentText(c.share)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function OpenBalance({ kind, actual }: { kind: "receivables" | "payables"; actual: Actual }) {
  const { money } = useApp();
  const { t } = useLocale();
  const b = actual[kind];
  const Icon = kind === "receivables" ? HandCoins : Receipt;
  return (
    <Link href={drillHref(b.drill)} className="rounded-lg px-1 hover:bg-accent/40">
      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <Icon className="size-3" /> {kind === "receivables" ? t("businessUi.profile.owedToIt") : t("businessUi.profile.itOwes")}
      </p>
      <p className="text-lg font-semibold tabular-nums">{money(b.outstanding)}</p>
      <p className={cn("text-xs", b.overdueCount ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
        {b.overdueCount ? t("businessUi.profile.overdueAmount", { amount: money(b.overdue) }) : t("businessUi.profile.openCount", { count: b.count })}
      </p>
    </Link>
  );
}

export function ProjectProfileView({
  profile,
  project,
  preset,
  tab,
  employees,
}: {
  profile: ProjectProfile;
  project: Project | null;
  preset: string;
  tab: ProjectTab;
  /** Loaded only on the payroll tab. */
  employees: EmployeeList | null;
}) {
  const { money, locale, canWrite, dateLocale } = useApp();
  const { t, locale: uiLocale } = useLocale();
  const monthLocale = uiLocale === "en" ? "en-GB" : uiLocale;
  const [editing, setEditing] = useState(false);
  const { actual, estimated } = profile;
  const compact = (v: number) => formatMoney(v, profile.currency, { locale, compact: true });
  const net = actual.netContribution.amount;
  const hasActivity =
    actual.revenue.amount !== 0 || actual.cost.amount !== 0 || actual.capitalInvested.amount !== 0 || actual.monthly.some((m) => m.revenue || m.cost);
  const tabHref = (next: ProjectTab) => {
    const query = new URLSearchParams();
    if (next !== "overview") query.set("tab", next);
    if (preset !== "all_time") query.set("preset", preset);
    return `/business/projects/${profile.project.id}${query.size ? `?${query}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <ParamTabs
        param="tab"
        label={t("businessUi.profile.tabsLabel")}
        value={tab}
        options={[
          { value: "overview", label: t("businessUi.profile.tabOverview") },
          { value: "revenue", label: t("business.projects.revenue"), count: actual.revenueByCategory.length },
          { value: "cost", label: t("business.projects.cost"), count: actual.costByCategory.length },
          { value: "payroll", label: t("businessUi.profile.tabPayroll") },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <RangeSelect preset={preset} fallback="all_time" range={profile.range} />
          {profile.project.status !== "active" && (
            <StatusBadge status={profile.project.status === "completed" ? "paid" : "paused"} label={t(`business.projects.${profile.project.status}`)} />
          )}
        </div>
        {canWrite && project && (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <Pencil className="size-3.5" /> {t("businessUi.profile.editProject")}
          </Button>
        )}
      </div>

      {profile.warnings.length > 0 && (
        <div className="space-y-1 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {profile.warnings.map((w) => (
            <p key={w} className="flex items-center gap-1.5">
              <CircleAlert className="size-3.5 shrink-0" /> {projectNote(w, t)}{" "}
              <Link href="/settings/currency" className="underline underline-offset-2">
                {t("businessUi.profile.addRate")}
              </Link>
            </p>
          ))}
        </div>
      )}

      {tab === "revenue" && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <StatCard
              icon={ArrowDownLeft}
              label={t("business.projects.revenue")}
              value={money(actual.revenue.amount)}
              tone="good"
              href={drillHref(actual.revenue.drill)}
              hint={t("businessUi.profile.revenueHint")}
            />
            <StatCard
              icon={TrendingUp}
              label={t("businessUi.profile.margin")}
              value={actual.margin === null ? "—" : percentText(actual.margin)}
              href={drillHref(actual.netContribution.drill)}
              hint={t("businessUi.profile.netHint", { amount: money(net, undefined, { signed: true }) })}
            />
            <StatCard
              icon={Repeat}
              label={t("businessUi.profile.expectedRecurring")}
              value={t("business.projects.perMonth", { amount: money(estimated.expectedRecurringRevenue.amount) })}
              href="/commitments"
              hint={t("businessUi.profile.scheduledIncome")}
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <Section title={t("businessUi.profile.revenueByCategory")} hint={t("businessUi.profile.revenueByCategoryHint")}>
                <CategoryList rows={actual.revenueByCategory} tone="good" empty={t("businessUi.profile.noRevenueByCategory")} />
              </Section>
              <Section title={t("businessUi.profile.revenueByMonth")} hint={t("businessUi.profile.revenueByMonthHint")}>
                {actual.revenueByMonth.length ? (
                  <ul className="divide-y divide-border">
                    {actual.revenueByMonth.map((m) => (
                      <li key={m.month} className="py-2">
                        <Link href={drillHref(m.drill)} className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1 hover:bg-accent/60">
                          <span className="text-sm font-medium">{formatMonth(m.month, dateLocale)}</span>
                          <span className="shrink-0 text-sm text-money-in tabular-nums">{money(m.amount)}</span>
                        </Link>
                        <ul className="mt-0.5 space-y-0.5 px-2">
                          {m.categories.map((c) => (
                            <li key={c.categoryId ?? "none"}>
                              <Link
                                href={drillHref(c.drill)}
                                className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground hover:text-foreground"
                              >
                                <span className="truncate">{categoryName(c, t)}</span>
                                <span className="shrink-0 tabular-nums">{money(c.amount)}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyNote>{t("businessUi.profile.noRevenueInRange")}</EmptyNote>
                )}
              </Section>
            </div>
            <div className="space-y-4">
              <Section title={t("businessUi.profile.owedToProject")} hint={t("businessUi.profile.owedToProjectHint")}>
                <OpenBalance kind="receivables" actual={actual} />
              </Section>
              <Section title={t("businessUi.profile.expectedRecurringRevenue")} href="/commitments" linkLabel={t("business.revenue.commitments")}>
                <RecurringList summary={estimated.expectedRecurringRevenue} empty={t("businessUi.profile.noExpectedIncome")} />
              </Section>
            </div>
          </div>
        </>
      )}

      {tab === "cost" && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <StatCard
              icon={ArrowUpRight}
              label={t("business.projects.cost")}
              value={money(actual.cost.amount)}
              href={drillHref(actual.cost.drill)}
              hint={t("businessUi.profile.costHint")}
            />
            <StatCard
              icon={Flame}
              label={t("businessUi.profile.spendingMonth")}
              value={money(actual.burn.monthlyBurn.amount)}
              href={drillHref(actual.burn.monthlyBurn.drill)}
              hint={actual.burn.months.length ? t("businessUi.profile.recentMonths") : t("businessUi.profile.needsCompleteMonth")}
            />
            <StatCard
              icon={Repeat}
              label={t("businessUi.profile.recurringCosts")}
              value={t("business.projects.perMonth", { amount: money(estimated.recurringMonthlyCost.amount) })}
              href="/commitments"
              hint={t("business.projects.scheduled")}
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title={t("businessUi.profile.costByCategory")} hint={t("businessUi.profile.costByCategoryHint")}>
              <CategoryList rows={actual.costByCategory} empty={t("businessUi.profile.noCostsByCategory")} />
            </Section>
            <Section title={t("businessUi.profile.byGroup")}>
              {actual.costByGroup.length ? (
                <ul className="divide-y divide-border">
                  {actual.costByGroup.map((g) => (
                    <li key={g.group}>
                      <Link href={groupDrillHref(g.drill, g.categoryIds)} className="flex items-center justify-between gap-3 py-1.5 hover:opacity-80">
                        <span className="min-w-0 truncate text-sm">{costGroupLabel(g.group, g.label, t)}</span>
                        <span className="shrink-0 text-sm tabular-nums">
                          {money(g.amount)} <span className="text-xs text-muted-foreground">{percentText(g.share)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote>{t("businessUi.profile.noCostsInRange")}</EmptyNote>
              )}
            </Section>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Section title={t("businessUi.profile.topVendors")} hint={t("businessUi.profile.topVendorsHint")}>
              {actual.topVendors.length ? (
                <ul className="divide-y divide-border">
                  {actual.topVendors.map((v) => (
                    <li key={v.counterpartyId ?? v.name}>
                      <Link href={drillHref(v.drill)} className="flex items-center justify-between gap-3 py-1.5 hover:opacity-80">
                        <span className="min-w-0">
                          <span className="block truncate text-sm">{payeeName(v, t)}</span>
                          <span className="text-xs text-muted-foreground">{t("business.revenue.payments", { count: v.count })}</span>
                        </span>
                        <span className="shrink-0 text-sm tabular-nums">{money(v.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote>{t("businessUi.profile.noPaymentsInRange")}</EmptyNote>
              )}
            </Section>
            <Section title={t("businessUi.profile.projectOwes")} hint={t("businessUi.profile.openBillsHint")}>
              <OpenBalance kind="payables" actual={actual} />
            </Section>
            <Section title={t("businessUi.profile.recurringCosts")} href="/commitments" linkLabel={t("business.revenue.commitments")}>
              <RecurringList summary={estimated.recurringMonthlyCost} empty={t("businessUi.profile.noRecurringCommitments")} />
            </Section>
          </div>
        </>
      )}

      {tab === "payroll" && employees && <ProjectPayroll employees={employees} projectId={profile.project.id} />}

      {tab === "overview" && (
        <>
          <Band kind="actual" title={t("businessUi.profile.whatHappened")} hint={t("businessUi.profile.whatHappenedHint")}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard
                icon={ArrowDownLeft}
                label={t("business.projects.revenue")}
                value={money(actual.revenue.amount)}
                tone="good"
                href={tabHref("revenue")}
                hint={t("businessUi.profile.byCategoryArrow")}
              />
              <StatCard
                icon={ArrowUpRight}
                label={t("business.projects.cost")}
                value={money(actual.cost.amount)}
                href={tabHref("cost")}
                hint={t("businessUi.profile.byCategoryArrow")}
              />
              <StatCard
                icon={TrendingUp}
                label={t("business.projects.netContribution")}
                value={money(net, undefined, { signed: true })}
                tone={net < 0 ? "danger" : "good"}
                href={drillHref(actual.netContribution.drill)}
                hint={
                  actual.margin === null ? t("businessUi.profile.noRevenueYet") : t("businessUi.profile.marginHint", { percent: percentText(actual.margin) })
                }
              />
              <StatCard
                icon={PiggyBank}
                label={t("businessUi.profile.capitalInvested")}
                value={money(actual.capitalInvested.amount)}
                href={drillHref(actual.capitalInvested.drill)}
                hint={
                  actual.ownerDrawings.amount
                    ? t("businessUi.profile.drawnOut", { amount: money(actual.ownerDrawings.amount) })
                    : t("businessUi.profile.ownerEquityIn")
                }
              />
            </div>

            {!hasActivity ? (
              <EmptyNote>{t("businessUi.profile.nothingTagged")}</EmptyNote>
            ) : (
              <Section title={t("businessUi.profile.revenueCostByMonth")} hint={t("businessUi.profile.revenueCostByMonthHint")}>
                <BarsChart
                  data={actual.monthly.map((m) => ({
                    label: m.month,
                    revenue: m.revenue,
                    cost: m.cost,
                  }))}
                  series={[
                    { key: "revenue", label: t("business.projects.revenue"), color: SERIES.primary },
                    { key: "cost", label: t("business.projects.cost"), color: SERIES.secondary },
                  ]}
                  format={(v) => money(v)}
                  axisFormat={compact}
                  tickFormat={(label) => monthTick(label, monthLocale)}
                  labelFormat={(label) => formatMonth(label, dateLocale)}
                />
              </Section>
            )}

            <div className="grid gap-4 lg:grid-cols-3">
              <Section
                title={t("businessUi.profile.burn")}
                hint={
                  actual.burn.months.length
                    ? t("businessUi.profile.averageOf", {
                        months: actual.burn.months.map((m) => formatMonth(m, monthLocale, true)).join(uiLocale === "ar-PS" ? "، " : ", "),
                      })
                    : t("businessUi.profile.needsCompleteMonth")
                }
              >
                <div className="grid grid-cols-2 gap-3">
                  <Link href={drillHref(actual.burn.monthlyBurn.drill)} className="rounded-lg px-1 hover:bg-accent/40">
                    <p className="text-xs text-muted-foreground">{t("businessUi.profile.spendingMonth")}</p>
                    <p className="text-lg font-semibold tabular-nums">{money(actual.burn.monthlyBurn.amount)}</p>
                  </Link>
                  <Link href={drillHref(actual.burn.netBurn.drill)} className="rounded-lg px-1 hover:bg-accent/40">
                    <p className="text-xs text-muted-foreground">{t("businessUi.profile.netBurnMonth")}</p>
                    <p className={cn("text-lg font-semibold tabular-nums", actual.burn.netBurn.amount < 0 && "text-money-in")}>
                      {actual.burn.netBurn.amount < 0
                        ? t("businessUi.profile.gained", { amount: money(-actual.burn.netBurn.amount) })
                        : money(actual.burn.netBurn.amount)}
                    </p>
                  </Link>
                </div>
              </Section>
              <Section title={t("businessUi.profile.budget")} hint={t("businessUi.profile.budgetHint")}>
                {actual.budget ? (
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <Link href={drillHref(actual.budget.spent.drill)} className="text-lg font-semibold tabular-nums hover:underline underline-offset-4">
                        {money(actual.budget.spent.amount)}
                      </Link>
                      <span className="text-xs text-muted-foreground">{t("businessUi.profile.ofAmount", { amount: money(actual.budget.amount) })}</span>
                    </div>
                    <ProgressBar
                      value={actual.budget.utilization ?? 0}
                      tone={(actual.budget.utilization ?? 0) > 100 ? "danger" : (actual.budget.utilization ?? 0) > 80 ? "warn" : "good"}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("businessUi.profile.usedPercent", { percent: percentText(actual.budget.utilization) })} ·{" "}
                      {(actual.budget.remaining ?? 0) >= 0
                        ? t("businessUi.profile.leftAmount", { amount: money(actual.budget.remaining) })
                        : t("businessUi.profile.overAmount", { amount: money(-(actual.budget.remaining ?? 0)) })}
                    </p>
                  </div>
                ) : (
                  <EmptyNote
                    action={
                      canWrite && project ? (
                        <Button size="xs" variant="outline" onClick={() => setEditing(true)}>
                          {t("businessUi.profile.setBudget")}
                        </Button>
                      ) : undefined
                    }
                  >
                    {t("businessUi.profile.noBudget")}
                  </EmptyNote>
                )}
              </Section>
              <Section title={t("businessUi.profile.openBalances")} hint={t("businessUi.profile.openBalancesHint")}>
                <div className="grid grid-cols-2 gap-3">
                  <OpenBalance kind="receivables" actual={actual} />
                  <OpenBalance kind="payables" actual={actual} />
                </div>
              </Section>
            </div>
          </Band>

          <Band kind="estimated" title={t("businessUi.profile.whatToExpect")} hint={t("businessUi.profile.whatToExpectHint")}>
            <Section title={t("businessUi.profile.runway")}>
              {estimated.runwayMonths !== null ? (
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-2xl font-semibold tabular-nums">
                    <Hourglass className="size-5 text-muted-foreground" />{" "}
                    {t("businessUi.profile.runwayMonths", { months: new Intl.NumberFormat(latinDigitsLocale(uiLocale)).format(estimated.runwayMonths) })}
                  </p>
                  <p className="text-xs text-muted-foreground">{estimated.runwayBasis && projectNote(estimated.runwayBasis, t)}</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {estimated.runwayUnavailableReason ? projectNote(estimated.runwayUnavailableReason, t) : t("businessUi.profile.notEnoughInfo")}
                </p>
              )}
            </Section>
          </Band>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <StatCard
              icon={Landmark}
              label={t("businessUi.profile.lifetimeRevenue")}
              value={money(actual.lifetime.revenue.amount)}
              href={drillHref(actual.lifetime.revenue.drill)}
            />
            <StatCard
              icon={Flame}
              label={t("businessUi.profile.lifetimeCost")}
              value={money(actual.lifetime.cost.amount)}
              href={drillHref(actual.lifetime.cost.drill)}
            />
            <StatCard
              icon={Repeat}
              label={t("businessUi.profile.lifetimeNet")}
              value={money(actual.lifetime.netContribution, undefined, {
                signed: true,
              })}
              tone={actual.lifetime.netContribution < 0 ? "danger" : "good"}
            />
          </div>
        </>
      )}

      {project && <ProjectFormDialog open={editing} onOpenChange={setEditing} project={project} />}
    </div>
  );
}
