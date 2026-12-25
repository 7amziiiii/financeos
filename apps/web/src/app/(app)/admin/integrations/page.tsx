import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminIntegrationsView } from "@/components/admin/admin-views";
import { api } from "@/lib/api/server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.adminIntegrations") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const data = await api<Parameters<typeof AdminIntegrationsView>[0]["data"]>("/admin/integrations");
  return (
    <AdminPage title={translate(locale, "routes.integrations")} description={translate(locale, "adminUi.pages.integrationsDescription")}>
      <AdminIntegrationsView data={data} />
    </AdminPage>
  );
}
