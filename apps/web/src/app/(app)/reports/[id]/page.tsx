import { notFound } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { reportTitle } from "@/components/reports/format";
import { ReportDetail } from "@/components/reports/report-detail";
import type { Report } from "@/components/reports/types";
import { apiOrNull } from "@/lib/api/server";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.report") };
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await getRequestLocale();
  const { id } = await params;
  const report = await apiOrNull<Report>(`/reports/${id}`);
  if (!report) notFound();
  return (
    <PageShell
      title={reportTitle(report, locale)}
      crumbs={[{ label: translate(locale, "routes.reports"), href: "/reports?tab=saved" }]}
      backHref="/reports?tab=saved"
    >
      <ReportDetail report={report} />
    </PageShell>
  );
}
