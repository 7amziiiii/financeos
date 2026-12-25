import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { AddGoalButton, GoalsView } from "@/components/planning/goals-view";
import { api } from "@/lib/api/server";
import type { GoalList } from "@/lib/api/types/planning";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: translate(locale, "planning.pages.dreamAssets") };
}

export default async function DreamAssetsPage() {
  const locale = await getRequestLocale();
  const list = await api<GoalList>("/goals", { query: { kind: "dream_asset" } });
  return (
    <PageShell
      title={translate(locale, "planning.pages.dreamAssets")}
      crumbs={[{ label: translate(locale, "planning.pages.goals"), href: "/goals" }]}
      actions={<AddGoalButton kind="dream_asset" label={translate(locale, "planning.pages.addDreamAsset")} />}
      width="wide"
    >
      <GoalsView list={list} variant="dream" />
    </PageShell>
  );
}
