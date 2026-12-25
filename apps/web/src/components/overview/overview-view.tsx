"use client";

import { relativeDays, type TransactionType } from "@financeos/core";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  CircleAlert,
  Flame,
  HandCoins,
  Inbox,
  Landmark,
  Lightbulb,
  Plug,
  Repeat,
  Scale,
  Sparkles,
  Tags,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useApp } from "@/components/app/app-context";
import { CategoryTile, Delta, EmptyNote, Pill, ProgressBar, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { openAddTransaction } from "@/components/app/global-actions";
import { BarsChart, SERIES } from "@/components/charts/charts";
import { monthTick } from "@/components/reports/format";
import { transferLabel } from "@/components/transactions/labels";
import { Button } from "@/components/ui/button";
import type { Account, CurrentWorkspace, Me, TransactionPage } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDay, formatMoney, percentText, timeAgo } from "@/lib/format";
import { formatMonth } from "@/lib/format-client";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import type { OverviewData } from "./types";

const TYPE_KEYS: Record<TransactionType, MessageKey> = {
  expense: "shell.form.expense",
  income: "shell.form.income",
  transfer: "shell.form.transfer",
  refund: "shell.form.refund",
  adjustment: "shell.form.adjustment",
  investment: "shell.form.investment",
  asset_purchase: "shell.form.assetPurchase",
  debt_payment: "shell.form.debtPayment",
  loan: "shell.form.loan",
  equity: "shell.form.equity",
};

export function OverviewView({
  me,
  workspace,
  overview,
  accounts,
  recent,
  monthTotals,
  today,
}: {
  me: Me;
  workspace: CurrentWorkspace;
  overview: OverviewData | null;
  accounts: Account[];
  recent: TransactionPage;
  monthTotals: TransactionPage["totals"];
  today: string;
}) {
  const { money, locale, isBusiness, canWrite, dateLocale } = useApp();
  const { t, locale: uiLocale } = useLocale();
  const compact = (v: number) => formatMoney(v, workspace.baseCurrency, { locale, compact: true });
  const cash = overview?.cash.total ?? accounts.reduce((sum, a) => sum + Math.max(0, a.baseBalance ?? 0), 0);
  const income = overview?.month.income ?? monthTotals.income;
  const expenses = overview?.month.expenses ?? monthTotals.expense;
  const net = income - expenses;
  const monthHref = (type: string) => `/transactions?period=this_month&type=${type}`;
  const firstName = me.user.name.split(" ")[0];
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: workspace.timezone }).format(new Date()));
  const attention = overview?.attention;

  const isEmpty = accounts.every((a) => a.entryCount === 0) && recent.total === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">
            {t(
              hour < 5
                ? "shell.overview.goodNight"
                : hour < 12
                  ? "shell.overview.goodMorning"
                  : hour < 17
                    ? "shell.overview.goodAfternoon"
                    : "shell.overview.goodEvening",
            )}
            {uiLocale === "ar-PS" ? "،" : ","} {firstName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {formatDay(today, "long", dateLocale)} · {workspace.name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" render={<Link href="/capture?mode=screenshot" />}>
            <Camera className="size-3.5" /> {t("shell.overview.scan")}
          </Button>
          <Button size="sm" onClick={() => openAddTransaction("expense")}>
            <ArrowUpRight className="size-3.5" /> {t("shell.overview.addExpense")}
          </Button>
        </div>
      </div>

      {isEmpty && (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-card/50 p-5 sm:flex-row sm:items-center">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t("shell.overview.startWithTransaction")}</p>
            <p className="text-sm text-muted-foreground">
              {t("shell.overview.welcomeText", { source: t(isBusiness ? "shell.overview.businessSource" : "shell.overview.bankFeed") })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" render={<Link href="/accounts" />} variant="outline">
              <Wallet className="size-3.5" /> {t("shell.overview.addAccounts")}
            </Button>
            <Button size="sm" render={<Link href="/integrations" />}>
              <Plug className="size-3.5" /> {t("shell.overview.connectApp")}
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          icon={Scale}
          label={t("shell.overview.netWorth")}
          value={overview?.netWorth ? compact(overview.netWorth.value) : "—"}
          hint={
            overview?.netWorth ? (
              <span className="flex flex-wrap items-center gap-x-1.5 whitespace-normal">
                <Delta value={overview.netWorth.changePct} /> {t("shell.overview.vsLastMonth")}
                {!overview.netWorth.complete && <CircleAlert className="size-3 text-amber-500" aria-label={t("shell.overview.incomplete")} />}
              </span>
            ) : (
              t("shell.overview.addAssetsDebts")
            )
          }
          href="/wealth/net-worth"
        />
        <StatCard
          icon={Wallet}
          label={t("shell.overview.cashPosition")}
          value={compact(cash)}
          hint={t("shell.overview.accountsCount", { count: accounts.length })}
          href="/accounts"
          tone="good"
        />
        <StatCard
          icon={ArrowDownLeft}
          label={t(isBusiness ? "shell.overview.revenueMonth" : "shell.overview.incomeMonth")}
          value={compact(income)}
          hint={<Delta value={overview?.month.incomeChangePct} />}
          href={monthHref("income")}
        />
        <StatCard
          icon={ArrowUpRight}
          label={t("shell.overview.spentMonth")}
          value={compact(expenses)}
          hint={<Delta value={overview?.month.expenseChangePct} goodWhen="down" />}
          href={monthHref("expense")}
        />
        <StatCard
          icon={TrendingUp}
          label={t("shell.overview.netCashFlow")}
          value={formatMoney(net, workspace.baseCurrency, { locale, compact: true, signed: true })}
          hint={
            overview?.month.savingsRate !== null && overview?.month.savingsRate !== undefined
              ? `${percentText(overview.month.savingsRate)} ${t(isBusiness ? "shell.overview.margin" : "shell.overview.saved")}`
              : t("shell.overview.thisMonth")
          }
          tone={net < 0 ? "danger" : "default"}
          href="/reports?tab=cash-flow"
        />
        {isBusiness ? (
          <StatCard
            icon={Flame}
            label={t("shell.overview.monthlyBurn")}
            value={overview?.business ? compact(overview.business.burn) : "—"}
            hint={t("shell.overview.averageThreeMonths")}
            href="/business/projects"
            tone="warn"
          />
        ) : (
          <StatCard
            icon={HandCoins}
            label={t("shell.overview.owedToYou")}
            value={overview ? compact(overview.receivables.outstanding) : "—"}
            hint={overview?.receivables.overdue ? `${compact(overview.receivables.overdue)} ${t("shell.overview.overdue")}` : t("shell.nav.receivables")}
            href="/wealth/receivables"
            tone={overview?.receivables.overdue ? "warn" : "default"}
          />
        )}
      </div>

      {attention && (
        <div className="flex flex-wrap gap-2">
          {attention.drafts > 0 && (
            <Pill icon={Inbox} href="/ai/inbox" tone="warn">
              {t("shell.overview.reviewDrafts", { count: attention.drafts })}
            </Pill>
          )}
          {attention.duplicates > 0 && (
            <Pill icon={AlertTriangle} href="/ai/inbox?kind=duplicate" tone="danger">
              {t("shell.overview.possibleDuplicates", { count: attention.duplicates })}
            </Pill>
          )}
          {attention.uncategorized > 0 && (
            <Pill icon={Tags} href="/transactions?categoryId=none&period=last_90_days" tone="info">
              {t("shell.overview.uncategorized", { count: attention.uncategorized })}
            </Pill>
          )}
          {attention.overdueCommitments > 0 && (
            <Pill icon={Repeat} href="/commitments" tone="danger">
              {t("shell.overview.paymentsNotRecorded", { count: attention.overdueCommitments })}
            </Pill>
          )}
          {attention.overdueReceivables > 0 && (
            <Pill icon={HandCoins} href="/wealth/receivables?status=overdue" tone="warn">
              {t("shell.overview.overdueReceivables", { count: attention.overdueReceivables })}
            </Pill>
          )}
          {overview?.integrations.failing ? (
            <Pill icon={Plug} href="/integrations" tone="danger">
              {t("shell.overview.integrationsFailing", { count: overview.integrations.failing })}
            </Pill>
          ) : null}
          {overview?.forecast?.belowThreshold && (
            <Pill icon={AlertTriangle} href="/ai/forecasts" tone="danger">
              {t("shell.overview.cashMayDip", {
                amount: compact(overview.forecast.lowest.balance),
                date: formatDay(overview.forecast.lowest.date, "short", dateLocale),
              })}
            </Pill>
          )}
        </div>
      )}

      <div className="columns-1 gap-4 lg:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid">
        <Section
          title={t(isBusiness ? "shell.overview.revenueCosts" : "shell.overview.incomeSpending")}
          hint={t("shell.overview.last12Months")}
          href="/reports"
        >
          {overview?.series.length ? (
            <BarsChart
              data={overview.series.map((m) => ({ label: m.month, income: m.income, expenses: m.expenses }))}
              series={[
                { key: "income", label: t(isBusiness ? "shell.overview.revenue" : "shell.overview.income"), color: SERIES.primary },
                { key: "expenses", label: t(isBusiness ? "shell.overview.costs" : "shell.overview.spending"), color: SERIES.secondary },
              ]}
              format={(v) => money(v)}
              axisFormat={compact}
              tickFormat={(label) => monthTick(label, dateLocale)}
              labelFormat={(label) => formatMonth(label, dateLocale)}
              height={200}
            />
          ) : (
            <EmptyNote>{t("shell.overview.monthlyTotals")}</EmptyNote>
          )}
        </Section>

        <Section title={t("shell.overview.moneyWent")} hint={t("shell.overview.byCategory")} href={monthHref("expense")}>
          {overview?.topCategories.length ? (
            <ul className="space-y-1">
              {overview.topCategories.map((category) => (
                <li key={category.categoryId ?? "none"}>
                  <Link href={category.href} className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60">
                    <CategoryTile icon={category.icon} color={category.color} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{category.categoryId === null ? t("shell.form.uncategorized") : category.name}</span>
                        <span className="shrink-0 text-sm tabular-nums">{money(category.amount)}</span>
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <ProgressBar value={category.share} className="h-1" />
                        <span className="w-20 shrink-0 text-end text-[11px] text-muted-foreground tabular-nums">
                          {category.count} · {category.share}%
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote
              action={
                <Button size="xs" variant="outline" onClick={() => openAddTransaction("expense")}>
                  {t("shell.overview.addAnExpense")}
                </Button>
              }
            >
              {t("shell.overview.noSpending")}
            </EmptyNote>
          )}
        </Section>

        <Section title={t("shell.overview.upcomingCommitments")} hint={t("shell.overview.next14Days")} href="/commitments">
          {overview?.upcoming.length ? (
            <ul className="divide-y divide-border">
              {overview.upcoming.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="flex items-center gap-3 py-2 hover:opacity-80">
                    <span className="w-16 shrink-0 text-xs tabular-nums text-muted-foreground">{formatDay(item.date, "short", dateLocale)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.overdue ? t("shell.overview.notRecorded") : relativeDays(item.date, today, dateLocale)} ·{" "}
                        {item.autoPay ? t("shell.overview.autoPay") : t("shell.overview.manual")}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-sm tabular-nums",
                        item.direction === "in" && "text-money-in",
                        item.overdue && "text-red-600 dark:text-red-400",
                      )}
                    >
                      {money(item.amount, item.currency)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote
              action={
                <Button size="xs" variant="outline" render={<Link href="/subscriptions?new=1" />}>
                  {t("shell.overview.trackSubscription")}
                </Button>
              }
            >
              {t("shell.overview.upcomingHint")}
            </EmptyNote>
          )}
        </Section>

        {isBusiness && (
          <Section title={t("shell.overview.projectPerformance")} hint={t("shell.overview.monthRevenueCost")} href="/business/projects">
            {overview?.business?.projects.length ? (
              <ul className="divide-y divide-border">
                {overview.business.projects.map((project) => (
                  <li key={project.id}>
                    <Link href={project.href} className="flex items-center gap-3 py-2 hover:opacity-80">
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: project.color ?? "var(--color-muted-foreground)" }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{project.name}</span>
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          {money(project.revenue)} {t("shell.overview.revenueIn")} · {money(project.cost)} {t("shell.overview.costOut")}
                          {project.budgetUsed !== null ? ` · ${t("shell.overview.budgetPct", { percent: project.budgetUsed })}` : ""}
                        </span>
                      </span>
                      <span className={cn("shrink-0 text-sm font-medium tabular-nums", project.net >= 0 ? "text-money-in" : "text-red-600 dark:text-red-400")}>
                        {money(project.net, undefined, { signed: true })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyNote>{t("shell.overview.assignTransactions")}</EmptyNote>
            )}
          </Section>
        )}

        <Section title={t("shell.nav.accounts")} hint={t("shell.overview.currentBalances")} href="/accounts">
          {accounts.length ? (
            <ul className="divide-y divide-border">
              {accounts.slice(0, 8).map((account) => (
                <li key={account.id}>
                  <Link href={`/accounts/${account.id}`} className="flex items-center justify-between gap-3 py-2 hover:opacity-80">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{account.name}</span>
                      <span className="block text-xs text-muted-foreground">{account.currency}</span>
                    </span>
                    <span className={cn("shrink-0 text-sm tabular-nums", account.balance < 0 && "text-red-600 dark:text-red-400")}>
                      {money(account.balance, account.currency)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote
              action={
                <Button size="xs" variant="outline" render={<Link href="/accounts" />}>
                  {t("shell.overview.addAccount")}
                </Button>
              }
            >
              {t("shell.overview.noAccounts")}
            </EmptyNote>
          )}
        </Section>

        <Section title={t("shell.overview.receivablesPayables")} href="/wealth/receivables">
          <div className="grid grid-cols-2 gap-3">
            <Link href="/wealth/receivables" className="rounded-lg border border-border p-3 hover:bg-accent/40">
              <p className="text-xs text-muted-foreground">{t("shell.overview.owedToYou")}</p>
              <p className="text-lg font-semibold tabular-nums">{overview ? money(overview.receivables.outstanding) : "—"}</p>
              <p className="text-xs text-muted-foreground">
                {overview?.receivables.overdue
                  ? `${money(overview.receivables.overdue)} ${t("shell.overview.overdue")}`
                  : t("shell.overview.openCount", { count: overview?.receivables.count ?? 0 })}
              </p>
            </Link>
            <Link href="/wealth/liabilities?view=payables" className="rounded-lg border border-border p-3 hover:bg-accent/40">
              <p className="text-xs text-muted-foreground">{t("shell.overview.owedByYou")}</p>
              <p className="text-lg font-semibold tabular-nums">{overview ? money(overview.payables.outstanding) : "—"}</p>
              <p className="text-xs text-muted-foreground">{t("shell.overview.openCount", { count: overview?.payables.count ?? 0 })}</p>
            </Link>
          </div>
        </Section>

        <Section title={t("shell.overview.goals")} href="/goals">
          {overview?.goals.length ? (
            <ul className="space-y-3">
              {overview.goals.map((goal) => (
                <li key={goal.id}>
                  <Link href={goal.href} className="block space-y-1.5 hover:opacity-80">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="flex items-center gap-1.5 truncate font-medium">
                        <Target className="size-3.5 text-muted-foreground" />
                        {goal.name}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {money(goal.current, goal.currency, { compact: true })} / {money(goal.target, goal.currency, { compact: true })}
                      </span>
                    </span>
                    <ProgressBar value={goal.progress} tone={goal.progress >= 100 ? "good" : "default"} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote
              action={
                <Button size="xs" variant="outline" render={<Link href="/goals?new=1" />}>
                  {t("shell.overview.setGoal")}
                </Button>
              }
            >
              {t(isBusiness ? "shell.overview.businessGoalHint" : "shell.overview.personalGoalHint")}
            </EmptyNote>
          )}
        </Section>

        <Section title={t("shell.overview.aiInsights")} hint={t("shell.overview.fromYourNumbers")} href="/ai/insights">
          {overview?.insights.length ? (
            <ul className="space-y-2">
              {overview.insights.map((insight) => (
                <li key={insight.id} className="flex gap-2.5 rounded-lg bg-muted/40 px-3 py-2">
                  <Lightbulb
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      insight.severity === "warning" || insight.severity === "critical" ? "text-amber-500" : "text-muted-foreground",
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{insight.title}</p>
                    {insight.body && <p className="text-xs text-muted-foreground">{insight.body}</p>}
                    {insight.href && (
                      <Link href={insight.href} className="text-xs text-foreground underline-offset-4 hover:underline">
                        {t("shell.overview.viewTransactions")}
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>{t("shell.overview.insightEmpty")}</EmptyNote>
          )}
        </Section>

        <Section title={t("shell.overview.recentActivity")} href="/transactions">
          {recent.items.length ? (
            <ul className="divide-y divide-border">
              {recent.items.map((tx) => {
                const incoming = tx.type !== "transfer" && tx.direction === "in";
                return (
                  <li key={tx.id} className="flex items-center gap-3 py-2">
                    <span className="w-14 shrink-0 text-xs tabular-nums text-muted-foreground">{formatDay(tx.date, "short", dateLocale)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">
                        {tx.type === "transfer"
                          ? transferLabel(tx.accountName ?? "—", tx.toAccountName ?? "—", uiLocale)
                          : (tx.counterpartyName ?? tx.merchant ?? tx.description ?? t(TYPE_KEYS[tx.type]))}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{tx.categoryName ?? tx.accountName}</span>
                    </span>
                    {tx.status !== "posted" && <StatusBadge status={tx.status} label={tx.status === "draft" ? t("shell.overview.review") : undefined} />}
                    <span className={cn("shrink-0 text-sm tabular-nums", incoming && "text-money-in")}>
                      {tx.type === "transfer" ? money(tx.amount, tx.currency) : money(incoming ? tx.amount : -tx.amount, tx.currency, { signed: incoming })}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyNote
              action={
                canWrite ? (
                  <Button size="sm" variant="outline" onClick={() => openAddTransaction("expense")}>
                    {t("shell.overview.addTransaction")}
                  </Button>
                ) : undefined
              }
            >
              {t("shell.overview.noTransactions")}
            </EmptyNote>
          )}
        </Section>

        <Section title={t("shell.overview.integrationHealth")} href="/integrations">
          {overview?.integrations.total ? (
            <ul className="divide-y divide-border">
              {overview.integrations.items.map((item) => (
                <li key={item.id}>
                  <Link href={`/integrations/${item.id}`} className="flex items-center justify-between gap-3 py-2 hover:opacity-80">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {item.lastSyncedAt ? t("shell.overview.synced", { timeAgo: timeAgo(item.lastSyncedAt, dateLocale) }) : t("shell.overview.notSynced")}
                      </span>
                    </span>
                    <StatusBadge status={item.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote
              action={
                <Button size="xs" variant="outline" render={<Link href="/integrations" />}>
                  <Landmark className="size-3.5" /> {t("shell.overview.connectApp")}
                </Button>
              }
            >
              {t("shell.overview.noSources")}
            </EmptyNote>
          )}
        </Section>
      </div>
    </div>
  );
}
