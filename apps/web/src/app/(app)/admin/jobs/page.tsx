import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminJobsView } from "@/components/admin/admin-views";
import { api } from "@/lib/api/server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.adminJobs") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const locale = await getRequestLocale();
  const { status } = await searchParams;
  const data = await api<Parameters<typeof AdminJobsView>[0]["data"]>("/admin/jobs", { query: { status } });
  return (
    <AdminPage title={translate(locale, "adminUi.pages.jobsTitle")} description={translate(locale, "adminUi.pages.jobsDescription")}>
      <AdminJobsView data={data} />
    </AdminPage>
  );
}
