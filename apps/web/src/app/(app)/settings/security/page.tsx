import { SecuritySettings } from "@/components/settings/account-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { type MessageKey, translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.security.title") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  return (
    <SettingsPage title={t("settings.pages.security.title")} description={t("settings.pages.security.description")}>
      <SecuritySettings />
    </SettingsPage>
  );
}
