import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { AddAssetButton, AssetsView } from "@/components/wealth/assets";
import { api } from "@/lib/api/server";
import type { AssetList } from "@/lib/api/types/wealth";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.assets") };
}

const STATUSES = ["owned", "sold", "disposed", "all"];

export default async function AssetsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const locale = await getRequestLocale();
  const { status: raw } = await searchParams;
  const status = raw && STATUSES.includes(raw) ? raw : "owned";
  const list = await api<AssetList>("/assets", { query: { status } });
  return (
    <PageShell
      title={translate(locale, "routes.assets")}
      crumbs={[{ label: translate(locale, "routes.wealth"), href: "/wealth/net-worth" }]}
      actions={<AddAssetButton />}
      width="wide"
    >
      <AssetsView list={list} status={status} />
    </PageShell>
  );
}
