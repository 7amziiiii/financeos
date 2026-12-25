import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { LiabilityDetailView } from "@/components/wealth/liabilities";
import { apiOrNull } from "@/lib/api/server";
import type { LiabilityDetail } from "@/lib/api/types/wealth";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.liability") };
}

export default async function LiabilityPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await getRequestLocale();
  const { id } = await params;
  const liability = await apiOrNull<LiabilityDetail>(`/liabilities/${id}`);
  if (!liability) notFound();
  return (
    <PageShell
      title={liability.name}
      crumbs={[
        { label: translate(locale, "routes.wealth"), href: "/wealth/net-worth" },
        { label: translate(locale, "routes.liabilities"), href: "/wealth/liabilities" },
      ]}
      backHref="/wealth/liabilities"
      width="wide"
    >
      <LiabilityDetailView liability={liability} />
    </PageShell>
  );
}
