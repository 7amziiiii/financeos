import { RuleSettings } from "@/components/settings/catalog-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { api } from "@/lib/api/server";
import type { Account, Category, CurrentWorkspace, Project, Rule } from "@/lib/api/types";
import { type MessageKey, translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.rules.title") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const workspace = await api<CurrentWorkspace>("/workspaces/current");
  const [rules, categories, accounts, projects] = await Promise.all([
    api<Rule[]>("/rules"),
    api<Category[]>("/categories"),
    api<Account[]>("/accounts"),
    workspace.kind === "business" ? api<Project[]>("/projects") : Promise.resolve([] as Project[]),
  ]);
  return (
    <SettingsPage title={t("settings.pages.rules.title")} description={t("settings.pages.rules.description")}>
      <RuleSettings rules={rules} categories={categories} projects={projects} accounts={accounts} />
    </SettingsPage>
  );
}
