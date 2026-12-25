import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { loadTransactions } from "@/components/transactions/load";
import { TransactionsView } from "@/components/transactions/transactions-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.expense") };
}

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const locale = await getRequestLocale();
  const data = await loadTransactions(searchParams, { tab: "expense", types: "expense,refund" });
  return (
    <PageShell title={translate(locale, "routes.expense")} width="wide">
      <TransactionsView
        {...data}
        lockedTab
        emptyTitle="No spending in this period"
        emptyDescription="Scan a bKash or card screenshot, type “৫০০ টাকার বাজার”, or add an expense by hand."
      />
    </PageShell>
  );
}
