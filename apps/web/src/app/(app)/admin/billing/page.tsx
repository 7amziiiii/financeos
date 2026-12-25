import { AdminPage } from "@/components/admin/admin-page";
import { AdminBillingPeople, AdminBillingSummaryCards } from "@/components/billing/admin-billing-people";
import { AdminBillingSettings } from "@/components/billing/admin-billing-settings";
import { api } from "@/lib/api/server";
import type { AdminBillingPayment, AdminBillingSummary, AdminBillingUser, BillingConfigView } from "@/lib/api/types/billing";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.adminBilling") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const [view, summary, users, payments] = await Promise.all([
    api<BillingConfigView>("/admin/billing"),
    api<AdminBillingSummary>("/admin/billing/summary"),
    api<AdminBillingUser[]>("/admin/billing/users"),
    api<AdminBillingPayment[]>("/admin/billing/payments", { query: { limit: 50 } }),
  ]);
  return (
    <AdminPage title={translate(locale, "billingUi.page.adminTitle")} description={translate(locale, "billingUi.page.adminDescription")}>
      <AdminBillingSummaryCards summary={summary} />
      <AdminBillingSettings view={view} />
      <AdminBillingPeople users={users} payments={payments} enabled={view.enabled} />
    </AdminPage>
  );
}
