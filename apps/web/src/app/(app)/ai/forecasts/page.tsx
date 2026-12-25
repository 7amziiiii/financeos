import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import { PageShell } from "@/components/app/page-shell";
import { ForecastView } from "@/components/reports/forecast-view";
import type { Forecast } from "@/components/reports/types";
import { api } from "@/lib/api/server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.forecasts") };
}

export default async function ForecastsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const locale = await getRequestLocale();
  const { days } = await searchParams;
  const horizon = [30, 60, 90].includes(Number(days)) ? Number(days) : 90;
  const forecast = await api<Forecast>("/analytics/forecast", { query: { days: horizon } });
  return (
    <PageShell title={translate(locale, "routes.cashForecast")} width="wide">
      <ForecastView forecast={forecast} />
    </PageShell>
  );
}
