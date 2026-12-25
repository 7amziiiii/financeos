import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import { BillingView } from "@/components/billing/billing-view";
import { SettingsPage } from "@/components/settings/settings-page";
import { api } from "@/lib/api/server";
import type { BillingOverview } from "@/lib/api/types/billing";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.planBilling") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const locale = await getRequestLocale();
  const { checkout } = await searchParams;
  const overview = await api<BillingOverview>("/billing");
  return (
    <SettingsPage title={translate(locale, "routes.planBilling")} description={translate(locale, "billingUi.page.settingsDescription")}>
      <BillingView overview={overview} checkout={checkout} />
    </SettingsPage>
  );
}
