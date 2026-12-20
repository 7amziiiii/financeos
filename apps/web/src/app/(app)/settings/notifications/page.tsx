import { NotificationSettings } from "@/components/settings/account-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { getRequestLocale } from "@/lib/locale-server";
import { translate, type MessageKey } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.notifications.title") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  return (
    <SettingsPage title={t("settings.pages.notifications.title")} description={t("settings.pages.notifications.description")}>
      <NotificationSettings />
    </SettingsPage>
  );
}
