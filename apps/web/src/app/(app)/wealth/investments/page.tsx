import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { AddInvestmentButton, InvestmentsView } from "@/components/wealth/investments";
import { api } from "@/lib/api/server";
import type { InvestmentList } from "@/lib/api/types/wealth";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.investments") };
}

const STATUSES = ["active", "closed", "all"];

export default async function InvestmentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const locale = await getRequestLocale();
  const { status: raw } = await searchParams;
  const status = raw && STATUSES.includes(raw) ? raw : "active";
  const list = await api<InvestmentList>("/investments", { query: { status } });
  return (
    <PageShell
      title={translate(locale, "routes.investments")}
      crumbs={[{ label: translate(locale, "routes.wealth"), href: "/wealth/net-worth" }]}
      actions={<AddInvestmentButton />}
      width="wide"
    >
      <InvestmentsView list={list} status={status} />
    </PageShell>
  );
}
