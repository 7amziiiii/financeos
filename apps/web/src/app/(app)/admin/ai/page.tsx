import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import type { AiConfigView } from "@financeos/core";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminAiView } from "@/components/admin/admin-views";
import { AiProviderSettings } from "@/components/admin/ai-provider-settings";
import { api } from "@/lib/api/server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.adminAi") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const [config, usage] = await Promise.all([
    api<AiConfigView>("/admin/ai-config"),
    api<Parameters<typeof AdminAiView>[0]["data"]>("/admin/ai-usage", { query: { days: 30 } }),
  ]);
  return (
    <AdminPage title={translate(locale, "adminUi.pages.aiTitle")} description={translate(locale, "adminUi.pages.aiDescription")}>
      <AiProviderSettings view={config} />
      <AdminAiView data={usage} />
    </AdminPage>
  );
}
