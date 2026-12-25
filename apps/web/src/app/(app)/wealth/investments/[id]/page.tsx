import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { InvestmentDetailView } from "@/components/wealth/investments";
import { apiOrNull } from "@/lib/api/server";
import type { InvestmentDetail } from "@/lib/api/types/wealth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.investment") };
}

export default async function InvestmentPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await getRequestLocale();
  const { id } = await params;
  const investment = await apiOrNull<InvestmentDetail>(`/investments/${id}`);
  if (!investment) notFound();
  return (
    <PageShell
      title={investment.name}
      crumbs={[
        { label: translate(locale, "routes.wealth"), href: "/wealth/net-worth" },
        { label: translate(locale, "routes.investments"), href: "/wealth/investments" },
      ]}
      backHref="/wealth/investments"
      width="wide"
    >
      <InvestmentDetailView investment={investment} />
    </PageShell>
  );
}
