import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { AssetDetailView } from "@/components/wealth/assets";
import { apiOrNull } from "@/lib/api/server";
import type { AssetDetail } from "@/lib/api/types/wealth";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.asset") };
}

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await getRequestLocale();
  const { id } = await params;
  const asset = await apiOrNull<AssetDetail>(`/assets/${id}`);
  if (!asset) notFound();
  return (
    <PageShell
      title={asset.name}
      crumbs={[
        { label: translate(locale, "routes.wealth"), href: "/wealth/net-worth" },
        { label: translate(locale, "routes.assets"), href: "/wealth/assets" },
      ]}
      backHref="/wealth/assets"
      width="wide"
    >
      <AssetDetailView asset={asset} />
    </PageShell>
  );
}
