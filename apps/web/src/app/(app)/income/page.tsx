import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { loadTransactions } from "@/components/transactions/load";
import { TransactionsView } from "@/components/transactions/transactions-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.income") };
}

export default async function IncomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const locale = await getRequestLocale();
  const data = await loadTransactions(searchParams, { tab: "income", types: "income" });
  const business = data.workspace.kind === "business";
  return (
    <PageShell title={translate(locale, business ? "routes.incomeRevenue" : "routes.income")} width="wide">
      <TransactionsView
        {...data}
        lockedTab
        emptyTitle={translate(locale, "routes.incomeEmptyTitle")}
        emptyDescription={
          business
            ? translate(locale, "routes.incomeBusinessEmpty")
            : translate(locale, "routes.incomePersonalEmpty")
        }
      />
    </PageShell>
  );
}
