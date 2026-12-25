import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { NetWorthView } from "@/components/wealth/net-worth";
import { api } from "@/lib/api/server";
import type { NetWorthCurrent, NetWorthHistory } from "@/lib/api/types/wealth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.netWorth") };
}

export default async function NetWorthPage() {
  const locale = await getRequestLocale();
  const [current, history] = await Promise.all([api<NetWorthCurrent>("/net-worth"), api<NetWorthHistory>("/net-worth/history", { query: { months: 12 } })]);
  return (
    <PageShell title={translate(locale, "routes.netWorth")} crumbs={[{ label: translate(locale, "routes.wealth") }]} width="wide">
      <NetWorthView current={current} history={history} />
    </PageShell>
  );
}
