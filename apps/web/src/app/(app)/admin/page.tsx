import { AdminPage } from "@/components/admin/admin-page";
import { type AdminOverview, AdminOverviewView } from "@/components/admin/admin-views";
import { type AdminSystem, SystemStatus } from "@/components/admin/system-status";
import { api } from "@/lib/api/server";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.admin") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const [data, system] = await Promise.all([api<AdminOverview>("/admin/overview"), api<AdminSystem>("/admin/system").catch(() => null)]);
  return (
    <AdminPage title={translate(locale, "adminUi.pages.platformTitle")} description={translate(locale, "adminUi.pages.platformDescription")}>
      {system && <SystemStatus data={system} />}
      <AdminOverviewView data={data} />
    </AdminPage>
  );
}
