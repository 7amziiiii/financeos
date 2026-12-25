import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { presetFrom } from "@/components/business/presets";
import { RevenueView } from "@/components/business/revenue";
import { api } from "@/lib/api/server";
import type { RevenueAnalytics } from "@/lib/api/types/business";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.revenue") };
}

export default async function RevenuePage({ searchParams }: { searchParams: Promise<{ preset?: string }> }) {
  const locale = await getRequestLocale();
  const { preset: raw } = await searchParams;
  const preset = presetFrom(raw, "last_12_months");
  const data = await api<RevenueAnalytics>("/revenue", { query: { preset } });
  return (
    <PageShell title={translate(locale, "routes.revenue")} crumbs={[{ label: translate(locale, "routes.business") }]} width="wide">
      <RevenueView data={data} preset={preset} />
    </PageShell>
  );
}
