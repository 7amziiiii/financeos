import { Suspense } from "react";
import { AuditLog } from "@/components/settings/misc-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { api } from "@/lib/api/server";
import { getRequestLocale } from "@/lib/locale-server";
import { translate, type MessageKey } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.audit.title") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const { page } = await searchParams;
  const data = await api<Parameters<typeof AuditLog>[0]["page"]>("/workspaces/current/audit", { query: { page: page ?? 1, pageSize: 50 } });
  return (
    <SettingsPage title={t("settings.pages.audit.title")} description={t("settings.pages.audit.description")}>
      <Suspense>
        <AuditLog page={data} />
      </Suspense>
    </SettingsPage>
  );
}
