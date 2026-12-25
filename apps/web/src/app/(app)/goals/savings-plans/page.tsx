import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { AddGoalButton, GoalsView } from "@/components/planning/goals-view";
import { api } from "@/lib/api/server";
import type { GoalDetail, GoalList } from "@/lib/api/types/planning";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: translate(locale, "planning.pages.savingsPlans") };
}

export default async function SavingsPlansPage() {
  const locale = await getRequestLocale();
  const list = await api<GoalList>("/goals", { query: { savingsPlan: true } });
  // Each plan's month-by-month planned vs actual comes with its detail.
  const details = await Promise.all(list.items.filter((g) => g.status === "active" || g.status === "paused").map((g) => api<GoalDetail>(`/goals/${g.id}`)));
  return (
    <PageShell
      title={translate(locale, "planning.pages.savingsPlans")}
      crumbs={[{ label: translate(locale, "planning.pages.goals"), href: "/goals" }]}
      actions={<AddGoalButton label={translate(locale, "planning.pages.startSavingsPlan")} />}
      width="wide"
    >
      <GoalsView list={list} variant="savings" details={details} />
    </PageShell>
  );
}
