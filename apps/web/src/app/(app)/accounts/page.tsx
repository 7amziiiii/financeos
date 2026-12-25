import type { Metadata } from "next";
import { AccountsView, AddAccountButton } from "@/components/accounts/accounts-view";
import { PageShell } from "@/components/app/page-shell";
import { api } from "@/lib/api/server";
import type { Account } from "@/lib/api/types";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: translate(locale, "money.accounts.page") };
}

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const { archived } = await searchParams;
  const locale = await getRequestLocale();
  const accounts = await api<Account[]>("/accounts", { query: { includeArchived: archived === "1" } });
  return (
    <PageShell title={translate(locale, "money.accounts.page")} actions={<AddAccountButton />}>
      <AccountsView accounts={accounts} />
    </PageShell>
  );
}
