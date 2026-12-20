import { CurrencySettings } from "@/components/settings/misc-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { api } from "@/lib/api/server";
import type { ExchangeRate } from "@/lib/api/types";
import { getRequestLocale } from "@/lib/locale-server";
import { translate, type MessageKey } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.currency.title") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const rates = await api<ExchangeRate[]>("/exchange-rates");
  return (
    <SettingsPage title={t("settings.pages.currency.title")} description={t("settings.pages.currency.description")}>
      <CurrencySettings rates={rates} />
    </SettingsPage>
  );
}
