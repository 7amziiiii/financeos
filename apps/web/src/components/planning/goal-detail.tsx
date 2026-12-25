"use client";

import { formatDay, formatMoney } from "@financeos/core";
import { ArrowRightLeft, CalendarClock, Minus, Pencil, PiggyBank, Plus, Target, Trash2, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyNote, Facts, ProgressBar, Section, StatCard } from "@/components/app/blocks";
import { BarsChart, SERIES, TrendChart } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { clientApi, errorMessage } from "@/lib/api/client";
import { fileUrl } from "@/lib/api/files";
import type { GoalContribution, GoalDetail } from "@/lib/api/types/planning";
import { cn } from "@/lib/cn";
import { formatMonth } from "@/lib/format-client";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { ContributionDialog, GOAL_KIND_MESSAGE_KEYS, GoalFormDialog } from "./goal-form";
import { OnTrackBadge, paceStatement } from "./goals-view";
import { ConfirmDialog } from "./occurrence-history";

export function GoalDetailView({ goal: g }: { goal: GoalDetail }) {
  const { money, canWrite, locale } = useApp();
  const { t } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [contributing, setContributing] = useState<"add" | "withdraw" | null>(null);
  const [removing, setRemoving] = useState<GoalContribution | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const removeContribution = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await clientApi(`/goals/${g.id}/contributions/${removing.id}`, { method: "DELETE" });
      toast.success(removing.transactionId ? t("planning.goalDetail.contributionRemovedVoided") : t("planning.goalDetail.contributionRemoved"));
      invalidateApiCache("/goals");
      setRemoving(null);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const result = await clientApi<{ deleted: boolean; archived: boolean }>(`/goals/${g.id}`, { method: "DELETE" });
      toast.success(result.deleted ? t("planning.goalDetail.goalDeleted") : t("planning.goalDetail.archivedContributions"));
      invalidateApiCache("/goals");
      router.push(g.kind === "dream_asset" ? "/goals/dream-assets" : "/goals");
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const plan = g.monthlyPlan ?? 0;
  const monthly = g.monthly.map((m) => ({ label: m.month, planned: m.planned ?? 0, actual: m.actual, cumulative: m.cumulative }));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {t(GOAL_KIND_MESSAGE_KEYS[g.kind])} ·{" "}
                {t("planning.goalView.priority", {
                  priority: t(
                    g.priority === "high" ? "planning.goalForm.high" : g.priority === "medium" ? "planning.goalForm.medium" : "planning.goalForm.low",
                  ),
                })}
              </p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{money(g.current, g.currency)}</p>
              <p className="text-sm text-muted-foreground">
                {t("planning.goalView.ofTarget", { amount: money(g.targetAmount, g.currency) })} · {g.progress.progress}%
              </p>
            </div>
            <OnTrackBadge goal={g} />
          </div>
          <ProgressBar value={g.progress.progress} tone={g.status === "achieved" ? "good" : g.progress.onTrack === false ? "warn" : "default"} />
          <p className={cn("rounded-lg px-3 py-2 text-sm", g.status === "achieved" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted")}>
            {paceStatement(g, money, t, dateLocale)}
          </p>
          {g.accountUnconverted && <p className="text-xs text-amber-600 dark:text-amber-400">{t("planning.goalDetail.accountUnconverted")}</p>}
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              {g.status !== "archived" && (
                <>
                  <Button size="sm" onClick={() => setContributing("add")}>
                    <Plus className="size-3.5" /> {t("planning.goalDetail.addMoney")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setContributing("withdraw")}>
                    <Minus className="size-3.5" /> {t("planning.goalDetail.withdraw")}
                  </Button>
                </>
              )}
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> {t("planning.goalDetail.edit")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                <Trash2 className="size-3.5" /> {g.contributions.length ? t("planning.goalDetail.archive") : t("planning.goalDetail.delete")}
              </Button>
            </div>
          )}
        </div>
        <Section title={t("planning.goalDetail.details")}>
          {g.imageFileId && (
            <a href={fileUrl(g.imageFileId)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-border">
              {/* biome-ignore lint/performance/noImgElement: authenticated file route, not a static asset */}
              <img src={fileUrl(g.imageFileId)} alt={g.name} className="max-h-56 w-full object-cover" />
            </a>
          )}
          <Facts
            items={[
              { label: t("planning.goalDetail.target"), value: <span className="tabular-nums">{money(g.targetAmount, g.currency)}</span> },
              {
                label: t("planning.goalDetail.targetDate"),
                value: g.targetDate ? formatDay(g.targetDate, "medium", dateLocale) : t("planning.goalDetail.none"),
              },
              {
                label: t("planning.goalDetail.progressFrom"),
                value:
                  g.currentSource === "account"
                    ? t("planning.goalDetail.accountBalance", { account: g.linkedAccountName ?? t("planning.goalForm.account") })
                    : t("planning.goalDetail.loggedContributions"),
              },
              { label: t("planning.goalDetail.startingAmount"), value: <span className="tabular-nums">{money(g.startingAmount, g.currency)}</span> },
              { label: t("planning.goalDetail.contributed"), value: <span className="tabular-nums">{money(g.contributed, g.currency)}</span> },
              g.monthlyPlan
                ? { label: t("planning.goalDetail.monthlyPlan"), value: <span className="tabular-nums">{money(g.monthlyPlan, g.currency)}</span> }
                : false,
              g.progress.requiredMonthly !== null
                ? {
                    label: t("planning.goalDetail.neededPerMonth"),
                    value: <span className="tabular-nums">{money(g.progress.requiredMonthly, g.currency)}</span>,
                  }
                : false,
              g.progress.monthsLeft !== null ? { label: t("planning.goalDetail.monthsLeft"), value: g.progress.monthsLeft } : false,
              g.progress.projectedCompletion
                ? { label: t("planning.goalDetail.projectedCompletion"), value: formatDay(g.progress.projectedCompletion, "medium", dateLocale) }
                : false,
              {
                label: t("planning.goalDetail.status"),
                value:
                  g.status === "achieved" && g.achievedAt
                    ? t("planning.goalDetail.achievedOn", { date: formatDay(g.achievedAt.slice(0, 10), "medium", dateLocale) })
                    : t(
                        g.status === "active"
                          ? "planning.goalForm.active"
                          : g.status === "paused"
                            ? "planning.goalForm.paused"
                            : g.status === "archived"
                              ? "planning.goalForm.archived"
                              : "planning.goalForm.achieved",
                      ),
              },
            ]}
          />
          {g.notes && <p className="whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-sm">{g.notes}</p>}
        </Section>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={PiggyBank}
          label={t("planning.goalDetail.saved")}
          value={money(g.current, g.currency)}
          hint={
            g.currency !== g.baseCurrency && g.currentBase !== null
              ? `≈ ${money(g.currentBase)}`
              : t("planningUi.goalDetailScreen.percentOfTarget", { percent: g.progress.progress })
          }
        />
        <StatCard
          icon={Target}
          label={t("planning.goalDetail.stillToGo")}
          value={money(g.progress.remaining, g.currency)}
          tone={g.progress.remaining === 0 ? "good" : "default"}
        />
        <StatCard
          icon={TrendingUp}
          label={t("planning.goalDetail.neededPerMonth")}
          value={g.progress.requiredMonthly !== null ? money(g.progress.requiredMonthly, g.currency) : "—"}
          hint={g.targetDate ? t("planning.goalDetail.byDate", { date: formatDay(g.targetDate, "short", dateLocale) }) : t("planning.goalDetail.setTargetDate")}
        />
        <StatCard
          icon={CalendarClock}
          label={t("planning.goalDetail.plannedPerMonth")}
          value={plan ? money(plan, g.currency) : "—"}
          hint={
            g.progress.onTrack === false
              ? t("planning.goalDetail.belowNeeded")
              : g.progress.onTrack
                ? t("planning.goalDetail.enoughOnTime")
                : t("planning.goalDetail.noPlan")
          }
          tone={g.progress.onTrack === false ? "warn" : "default"}
        />
      </div>

      <Section title={plan ? t("planning.goalDetail.plannedVsSaved") : t("planning.goalDetail.savedOverTime")} hint={t("planning.goalDetail.byMonth")}>
        {monthly.length === 0 ? (
          <EmptyNote>{t("planning.goalDetail.noContributions")}</EmptyNote>
        ) : plan ? (
          <BarsChart
            data={monthly}
            series={[
              { key: "planned", label: t("planning.goalDetail.planned"), color: SERIES.secondary },
              { key: "actual", label: t("planning.goalDetail.saved"), color: SERIES.primary },
            ]}
            format={(v) => money(v, g.currency)}
            axisFormat={(v) => formatMoney(v, g.currency, { locale, compact: true })}
            tickFormat={(label) => formatMonth(label, dateLocale, true)}
            labelFormat={(label) => formatMonth(label, dateLocale)}
            height={200}
          />
        ) : (
          <TrendChart
            data={monthly}
            series={[{ key: "cumulative", label: t("planning.goalDetail.saved"), color: SERIES.primary }]}
            format={(v) => money(v, g.currency)}
            axisFormat={(v) => formatMoney(v, g.currency, { locale, compact: true })}
            tickFormat={(label) => formatMonth(label, dateLocale, true)}
            labelFormat={(label) => formatMonth(label, dateLocale)}
            height={200}
          />
        )}
      </Section>

      <Section
        title={t("planning.goalDetail.contributions")}
        hint={g.currentSource === "account" ? t("planning.goalDetail.accountProgressHint") : t("planning.goalDetail.contributionsHint")}
      >
        {g.contributions.length === 0 ? (
          <EmptyNote
            action={
              canWrite && g.status !== "archived" ? (
                <Button size="xs" variant="outline" onClick={() => setContributing("add")}>
                  <Plus className="size-3.5" /> {t("planning.goalDetail.addMoney")}
                </Button>
              ) : undefined
            }
          >
            {t("planningUi.goalDetailScreen.nothingLogged")}
          </EmptyNote>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                  <th>{t("planning.goalDetail.date")}</th>
                  <th className="hidden sm:table-cell">{t("planning.goalDetail.note")}</th>
                  <th className="hidden md:table-cell">{t("planning.goalDetail.transfer")}</th>
                  <th className="text-end!">{t("planning.goalDetail.amount")}</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {g.contributions.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 tabular-nums">{formatDay(c.date, "medium", dateLocale)}</td>
                    <td className="hidden max-w-60 truncate px-3 py-2 text-muted-foreground sm:table-cell">{c.note ?? "—"}</td>
                    <td className="hidden px-3 py-2 md:table-cell">
                      {c.transactionHref ? (
                        <Link href={c.transactionHref} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                          <ArrowRightLeft className="size-3" />{" "}
                          {c.transaction?.status === "void" ? t("planning.goalDetail.voidedTransfer") : t("planning.goalDetail.transfer")}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className={cn("px-3 py-2 text-end font-medium tabular-nums", c.amount > 0 ? "text-money-in" : "text-red-600 dark:text-red-400")}>
                      {money(c.amount, g.currency, { signed: true })}
                    </td>
                    <td className="px-2 py-2 text-end">
                      {canWrite && (
                        <Button size="icon-xs" variant="ghost" aria-label={t("planning.goalDetail.removeContribution")} onClick={() => setRemoving(c)}>
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <GoalFormDialog open={editing} onOpenChange={setEditing} goal={g} />
      <ContributionDialog goal={contributing ? g : null} mode={contributing ?? "add"} onClose={() => setContributing(null)} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("planning.goalDetail.removeTitle")}
        description={removing?.transactionId ? t("planning.goalDetail.removeTransferDescription") : t("planning.goalDetail.removeOnlyDescription")}
        confirmLabel={t("planning.goalDetail.remove")}
        busy={busy}
        onConfirm={() => void removeContribution()}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={g.contributions.length ? t("planning.goalDetail.archiveTitle", { name: g.name }) : t("planning.goalDetail.deleteTitle", { name: g.name })}
        description={g.contributions.length ? t("planning.goalDetail.archiveDescription") : t("planning.goalDetail.deleteDescription")}
        confirmLabel={g.contributions.length ? t("planning.goalDetail.archiveConfirm") : t("planning.goalDetail.deleteConfirm")}
        busy={busy}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
