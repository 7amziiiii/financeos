import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { SubscriptionDetailView } from "@/components/planning/subscription-detail";
import { apiOrNull } from "@/lib/api/server";
import type { SubscriptionDetail } from "@/lib/api/types/planning";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.subscription") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SubscriptionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getRequestLocale();
  if (!UUID.test(id)) notFound();
  const subscription = await apiOrNull<SubscriptionDetail>(`/subscriptions/${id}`);
  if (!subscription) notFound();
  return (
    <PageShell
      title={subscription.name}
      crumbs={[{ label: translate(locale, "planning.pages.subscriptions"), href: "/subscriptions" }]}
      backHref="/subscriptions"
      width="wide"
    >
      <SubscriptionDetailView subscription={subscription} />
    </PageShell>
  );
}
