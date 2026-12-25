"use client";

import type { AccountKind } from "@financeos/core";
import { Banknote, Bitcoin, CheckCircle2, CircleAlert, CreditCard, Landmark, Plus, Smartphone, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyState, StatCard } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import type { Account } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import { isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { AccountFormDialog } from "./account-form";
import { relativeTime } from "./relative-time";

const KIND_ICON: Partial<Record<AccountKind, typeof Wallet>> = {
  bank: Landmark,
  cash: Banknote,
  mobile_wallet: Smartphone,
  card: CreditCard,
  crypto_wallet: Bitcoin,
};

const ORDER: AccountKind[] = ["bank", "mobile_wallet", "cash", "digital_wallet", "payment_processor", "crypto_wallet", "savings", "card", "loan", "other"];

export function AccountsView({ accounts }: { accounts: Account[] }) {
  const { money, canWrite, dateLocale } = useApp();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  const assets = accounts.filter((a) => a.includeInNetWorth && (a.baseBalance ?? 0) >= 0);
  const owed = accounts.filter((a) => a.includeInNetWorth && (a.baseBalance ?? 0) < 0);
  const cash = assets.reduce((sum, a) => sum + (a.baseBalance ?? 0), 0);
  const debt = owed.reduce((sum, a) => sum - (a.baseBalance ?? 0), 0);
  const unconverted = accounts.filter((a) => a.baseBalance === null);
  const groups = ORDER.map((kind) => ({ kind, items: accounts.filter((a) => a.kind === kind) })).filter((g) => g.items.length);

  if (accounts.length === 0) {
    return (
      <>
        <EmptyState
          icon={Wallet}
          title={t("money.accounts.empty.title")}
          description={t("money.accounts.empty.description")}
          action={
            canWrite ? (
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus className="size-3.5" /> {t("money.accounts.add")}
              </Button>
            ) : undefined
          }
        />
        <AccountFormDialog open={open} onOpenChange={setOpen} />
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Wallet}
          label={t("money.accounts.stats.cashPosition")}
          value={money(cash)}
          hint={t(assets.length === 1 ? "money.accounts.stats.oneAccount" : "money.accounts.stats.manyAccounts", { count: assets.length })}
          tone="good"
        />
        <StatCard
          icon={CreditCard}
          label={t("money.accounts.stats.owed")}
          value={money(debt)}
          hint={owed.length ? t("money.accounts.stats.inDebt", { count: owed.length }) : t("money.accounts.stats.nothingOwed")}
          tone={debt > 0 ? "warn" : "default"}
        />
        <StatCard icon={Landmark} label={t("money.accounts.stats.netAcross")} value={money(cash - debt)} />
        <StatCard
          icon={unconverted.length ? CircleAlert : CheckCircle2}
          label={t("money.accounts.stats.currencies")}
          value={[...new Set(accounts.map((a) => a.currency))].join(" · ")}
          hint={unconverted.length ? t("money.accounts.stats.withoutRate", { count: unconverted.length }) : t("money.accounts.stats.allConverted")}
          tone={unconverted.length ? "warn" : "default"}
          href={unconverted.length ? "/settings/currency" : undefined}
        />
      </div>

      {groups.map((group) => (
        <section key={group.kind} className="space-y-2">
          <h2 className="px-1 text-xs font-medium text-muted-foreground">{t(`money.accounts.kind.${group.kind}` as never)}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.items.map((account) => {
              const Icon = KIND_ICON[account.kind] ?? Wallet;
              const negative = account.balance < 0;
              const utilization = account.creditLimit ? Math.min(100, Math.round((Math.abs(Math.min(0, account.balance)) / account.creditLimit) * 100)) : null;
              return (
                <Link
                  key={account.id}
                  href={`/accounts/${account.id}`}
                  className="block rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{account.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[account.institution, account.mask ? isolateText(`•••• ${account.mask}`) : null, account.currency].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                    {account.status === "archived" && <span className="text-[11px] text-muted-foreground">{t("money.accounts.archived")}</span>}
                  </div>
                  <div className={cn("mt-3 text-xl font-semibold tabular-nums", negative && "text-red-600 dark:text-red-400")}>
                    {money(account.balance, account.currency)}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="truncate">
                      {account.baseBalance !== null && account.balance !== account.baseBalance
                        ? `≈ ${money(account.baseBalance)}`
                        : t(account.entryCount === 1 ? "money.accounts.transaction" : "money.accounts.transactions", { count: account.entryCount })}
                    </span>
                    <span className="shrink-0">
                      {account.lastReconciledAt
                        ? t("money.accounts.reconciled", { when: relativeTime(account.lastReconciledAt, dateLocale) })
                        : account.lastActivity
                          ? t("money.accounts.lastUsed", { date: formatDay(account.lastActivity, "short", dateLocale) })
                          : t("money.accounts.noActivity")}
                    </span>
                  </div>
                  {utilization !== null && (
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn("h-full rounded-full", utilization > 80 ? "bg-red-500" : utilization > 50 ? "bg-amber-500" : "bg-emerald-500")}
                        style={{ width: `${utilization}%` }}
                      />
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
      <AccountFormDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

export function AddAccountButton() {
  const { canWrite } = useApp();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <>
      <Button size="xs" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t("money.accounts.add")}
      </Button>
      <AccountFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
