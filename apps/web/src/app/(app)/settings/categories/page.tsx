import { CategorySettings } from "@/components/settings/catalog-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { api } from "@/lib/api/server";
import type { Category } from "@/lib/api/types";
import { getRequestLocale } from "@/lib/locale-server";
import { translate, type MessageKey } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.categories.title") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const categories = await api<Category[]>("/categories", { query: { includeArchived: true } });
  return (
    <SettingsPage title={t("settings.pages.categories.title")} description={t("settings.pages.categories.description")}>
      <CategorySettings categories={categories} />
    </SettingsPage>
  );
}
