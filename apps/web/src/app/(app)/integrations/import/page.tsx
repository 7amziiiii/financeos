import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { ImportWizard, RecentImports } from "@/components/integrations/import-wizard";
import { api } from "@/lib/api/server";
import type { Account, Category, CurrentWorkspace, Project } from "@/lib/api/types";
import type { ImportBatch, Page } from "@/lib/api/types/integrations";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.importStatement") };
}

export default async function ImportPage() {
  const locale = await getRequestLocale();
  const workspace = await api<CurrentWorkspace>("/workspaces/current");
  const [recent, accounts, categories, projects] = await Promise.all([
    api<Page<ImportBatch>>("/imports", { query: { pageSize: 15 } }),
    api<Account[]>("/accounts"),
    api<Category[]>("/categories"),
    workspace.kind === "business" ? api<Project[]>("/projects") : Promise.resolve([] as Project[]),
  ]);
  return (
    <PageShell
      frame="settings"
      title={translate(locale, "routes.importStatement")}
      crumbs={[{ label: translate(locale, "routes.integrations"), href: "/integrations" }]}
      width="wide"
    >
      <ImportWizard initial={null} accounts={accounts} categories={categories} projects={projects} />
      <RecentImports batches={recent.items} />
    </PageShell>
  );
}
