import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminUsersView } from "@/components/admin/admin-views";
import { api } from "@/lib/api/server";
import type { Me } from "@/lib/api/types";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.adminUsers") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const locale = await getRequestLocale();
  const { q, page } = await searchParams;
  const [me, data] = await Promise.all([
    api<Me>("/me"),
    api<Parameters<typeof AdminUsersView>[0]["page"]>("/admin/users", { query: { q, page: page ?? 1, pageSize: 50 } }),
  ]);
  return (
    <AdminPage title={translate(locale, "adminUi.pages.usersTitle")} description={translate(locale, "adminUi.pages.usersDescription")}>
      <AdminUsersView page={data} currentUserId={me.user.id} />
    </AdminPage>
  );
}
