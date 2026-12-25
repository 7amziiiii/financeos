import { AdminPage } from "@/components/admin/admin-page";
import { AdminWorkspacesView } from "@/components/admin/admin-views";
import { api } from "@/lib/api/server";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.adminWorkspaces") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const locale = await getRequestLocale();
  const { q, page } = await searchParams;
  const data = await api<Parameters<typeof AdminWorkspacesView>[0]["page"]>("/admin/workspaces", { query: { q, page: page ?? 1, pageSize: 50 } });
  return (
    <AdminPage title={translate(locale, "adminUi.pages.workspacesTitle")} description={translate(locale, "adminUi.pages.workspacesDescription")}>
      <AdminWorkspacesView page={data} />
    </AdminPage>
  );
}
