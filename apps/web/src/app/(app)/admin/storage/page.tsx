import type { StorageConfigView } from "@financeos/core";
import { AdminPage } from "@/components/admin/admin-page";
import { StorageSettings } from "@/components/admin/storage-settings";
import { api } from "@/lib/api/server";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.adminStorage") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const view = await api<StorageConfigView>("/admin/storage");
  return (
    <AdminPage title={translate(locale, "adminUi.pages.storageTitle")} description={translate(locale, "adminUi.pages.storageDescription")}>
      <StorageSettings view={view} />
    </AdminPage>
  );
}
