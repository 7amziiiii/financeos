import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { ReceivableDetailView } from "@/components/wealth/receivables";
import { apiOrNull } from "@/lib/api/server";
import type { ReceivableDetail } from "@/lib/api/types/wealth";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.receivable") };
}

export default async function ReceivablePage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await getRequestLocale();
  const { id } = await params;
  const receivable = await apiOrNull<ReceivableDetail>(`/receivables/${id}`);
  if (!receivable) notFound();
  return (
    <PageShell
      title={receivable.title}
      crumbs={[
        { label: translate(locale, "routes.wealth"), href: "/wealth/net-worth" },
        { label: translate(locale, "routes.receivables"), href: "/wealth/receivables" },
      ]}
      backHref="/wealth/receivables"
      width="wide"
    >
      <ReceivableDetailView receivable={receivable} />
    </PageShell>
  );
}
