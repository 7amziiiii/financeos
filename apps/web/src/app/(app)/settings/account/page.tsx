import { DataAccountSettings, type DeletionCheck } from "@/components/settings/data-account";
import { SettingsPage } from "@/components/settings/settings-page";
import { api } from "@/lib/api/server";
import { getRequestLocale } from "@/lib/locale-server";
import { translate, type MessageKey } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.account.title") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const check = await api<DeletionCheck>("/account/deletion-check");
  return (
    <SettingsPage title={t("settings.pages.account.title")} description={t("settings.pages.account.description")}>
      <DataAccountSettings check={check} />
    </SettingsPage>
  );
}
