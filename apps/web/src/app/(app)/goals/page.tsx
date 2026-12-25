import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { AddGoalButton, GoalsView } from "@/components/planning/goals-view";
import { api } from "@/lib/api/server";
import { fromSearchParams } from "@/lib/api/shared";
import type { GoalList } from "@/lib/api/types/planning";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: translate(locale, "planning.pages.financialGoals") };
}

export default async function GoalsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = fromSearchParams(await searchParams);
  const locale = await getRequestLocale();
  if (params.focus && /^[0-9a-f-]{36}$/i.test(params.focus)) redirect(`/goals/${params.focus}`);
  const list = await api<GoalList>("/goals");
  return (
    <PageShell
      title={translate(locale, "planning.pages.financialGoals")}
      crumbs={[{ label: translate(locale, "planning.pages.goals") }]}
      actions={<AddGoalButton />}
      width="wide"
    >
      <GoalsView list={list} variant="all" />
    </PageShell>
  );
}
