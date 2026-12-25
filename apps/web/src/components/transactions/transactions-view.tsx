"use client";

import { latinDigitsLocale, monthKey } from "@financeos/core";
import { ArrowLeftRight, ChevronLeft, ChevronRight, Paperclip, Plus, Search, Sparkles, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useApp } from "@/components/app/app-context";
import { CategoryChip, ConfidenceMeter, EmptyState, StatusBadge } from "@/components/app/blocks";
import { openAddTransaction } from "@/components/app/global-actions";
import { TransactionDetailDrawer } from "@/components/transactions/transaction-detail";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Account, Category, Project, TransactionListItem, TransactionPage } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import { formatMonth } from "@/lib/format-client";
import { useLocale } from "@/lib/locale-context";
import { PERIODS, type TransactionFilters, TYPE_TABS } from "./filters";
import { filterValueLabel, periodName, transferLabel } from "./labels";

const ALL = "__all__";

export type TransactionsViewProps = {
  page: TransactionPage;
  filters: TransactionFilters;
  range: { from?: string; to?: string };
  accounts: Account[];
  categories: Category[];
  projects: Project[];
  /** Hide the type tabs on preset pages (Income, Expenses, Transfers). */
  lockedTab?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
};

function Stat({ label, value, tone }: { label: string; value: string; tone?: "in" | "out" }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <div className={cn("truncate text-lg font-semibold tabular-nums", tone === "in" && "text-money-in")}>{value}</div>
      <div className="truncate text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

export function TransactionsView({ page, filters, range, accounts, categories, projects, lockedTab, emptyTitle, emptyDescription }: TransactionsViewProps) {
  const { money, isBusiness, locale, canWrite, dateLocale } = useApp();
  const { t, locale: uiLocale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.q ?? "");
  // ?open=<id> (from a copilot card or a link) opens that transaction's details.
  const [selected, setSelected] = useState<string | null>(() => searchParams.get("open"));

  useEffect(() => setQuery(filters.q ?? ""), [filters.q]);

  const update = (changes: Record<string, string | null | undefined>, resetPage = true) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === undefined || value === "" || value === ALL) params.delete(key);
      else params.set(key, value);
    }
    if (resetPage) params.delete("page");
    startTransition(() => router.push(`${pathname}${params.size ? `?${params}` : ""}`, { scroll: false }));
  };

  // Debounced search.
  // biome-ignore lint/correctness/useExhaustiveDependencies: debounce on query only
  useEffect(() => {
    if ((filters.q ?? "") === query) return;
    const timer = setTimeout(() => update({ q: query.trim() || null }), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name;
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const net = page.totals.income - page.totals.expense;
  const activeChips: Array<{ key: string; label: string }> = [
    filters.accountId
      ? { key: "accountId", label: `${t("money.transactions.filters.account")}: ${accounts.find((a) => a.id === filters.accountId)?.name ?? "…"}` }
      : null,
    filters.categoryId
      ? {
          key: "categoryId",
          label:
            filters.categoryId === "none"
              ? t("money.transactions.filters.uncategorized")
              : `${t("money.transactions.filters.category")}: ${categoryName(filters.categoryId) ?? "…"}`,
        }
      : null,
    filters.projectId
      ? {
          key: "projectId",
          label:
            filters.projectId === "none"
              ? t("money.transactions.filters.noProject")
              : `${t("money.transactions.filters.project")}: ${projects.find((p) => p.id === filters.projectId)?.name ?? "…"}`,
        }
      : null,
    filters.status ? { key: "status", label: t("money.transactions.filters.status", { value: filterValueLabel("statuses", filters.status, uiLocale) }) } : null,
    filters.source ? { key: "source", label: t("money.transactions.filters.source", { value: filterValueLabel("sources", filters.source, uiLocale) }) } : null,
    filters.counterpartyId ? { key: "counterpartyId", label: t("money.transactions.filters.merchant") } : null,
    filters.commitmentId ? { key: "commitmentId", label: t("money.transactions.filters.commitment") } : null,
    filters.ids ? { key: "ids", label: t("money.transactions.filters.selected", { count: filters.ids.split(",").length }) } : null,
  ].filter((chip): chip is { key: string; label: string } => chip !== null);

  const addType = filters.tab === "income" || filters.tab === "transfer" ? filters.tab : "expense";
  const periodLabel =
    filters.period === "custom"
      ? `${range.from ? formatDay(range.from, "medium", dateLocale) : "…"} – ${range.to ? formatDay(range.to, "medium", dateLocale) : "…"}`
      : periodName(filters.period, uiLocale);

  return (
    <div className={cn("space-y-4 transition-opacity", pending && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={filters.period} onValueChange={(value) => typeof value === "string" && update({ period: value, from: null, to: null })}>
          <SelectTrigger size="sm" className="w-44">
            <SelectValue>{periodLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {t(`money.transactions.periods.${p.value}` as never)}
              </SelectItem>
            ))}
            {filters.period === "custom" && <SelectItem value="custom">{periodLabel}</SelectItem>}
          </SelectContent>
        </Select>
        <Select value={filters.accountId ?? ALL} onValueChange={(value) => typeof value === "string" && update({ accountId: value })}>
          <SelectTrigger size="sm" className="w-40">
            <SelectValue>
              {filters.accountId
                ? (accounts.find((a) => a.id === filters.accountId)?.name ?? t("money.transactions.filters.account"))
                : t("money.transactions.filters.allAccounts")}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("money.transactions.filters.allAccounts")}</SelectItem>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.categoryId ?? ALL} onValueChange={(value) => typeof value === "string" && update({ categoryId: value })}>
          <SelectTrigger size="sm" className="w-44">
            <SelectValue>
              {filters.categoryId
                ? filters.categoryId === "none"
                  ? t("money.transactions.filters.uncategorized")
                  : (categoryName(filters.categoryId) ?? t("money.transactions.filters.category"))
                : t("money.transactions.filters.allCategories")}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("money.transactions.filters.allCategories")}</SelectItem>
            <SelectItem value="none">{t("money.transactions.filters.uncategorized")}</SelectItem>
            {categories
              .filter((c) => !c.archived)
              .map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className={cn(c.parentId && "ps-3 text-muted-foreground")}>{c.name}</span>
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        {isBusiness && (
          <Select value={filters.projectId ?? ALL} onValueChange={(value) => typeof value === "string" && update({ projectId: value })}>
            <SelectTrigger size="sm" className="w-40">
              <SelectValue>
                {filters.projectId
                  ? filters.projectId === "none"
                    ? t("money.transactions.filters.noProject")
                    : (projects.find((p) => p.id === filters.projectId)?.name ?? t("money.transactions.filters.project"))
                  : t("money.transactions.filters.allProjects")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("money.transactions.filters.allProjects")}</SelectItem>
              <SelectItem value="none">{t("money.transactions.filters.noProject")}</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {canWrite && (
          <Button size="sm" className="ms-auto gap-1" onClick={() => openAddTransaction(addType)}>
            <Plus className="size-3.5" />
            {t("money.transactions.add")}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 divide-border rounded-lg border border-border sm:grid-cols-4 sm:divide-x">
        <Stat label={t("money.transactions.income")} value={money(page.totals.income)} tone={page.totals.income > 0 ? "in" : undefined} />
        <Stat label={t("money.transactions.spending")} value={money(page.totals.expense)} />
        <Stat label={t("money.transactions.net")} value={money(net, undefined, { signed: true })} tone={net > 0 ? "in" : undefined} />
        <Stat label={t("money.transactions.count")} value={page.total.toLocaleString(latinDigitsLocale(locale))} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!lockedTab && (
          <div role="tablist" aria-label={t("money.transactions.type")} className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/50 p-1">
            {TYPE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={filters.tab === tab.value}
                onClick={() => update({ tab: tab.value === "all" ? null : tab.value, type: null })}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs transition-colors",
                  filters.tab === tab.value ? "bg-background font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(`money.transactions.tabs.${tab.value === "expense" ? "expenses" : tab.value === "transfer" ? "transfers" : tab.value}` as never)}
              </button>
            ))}
          </div>
        )}
        {activeChips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => update({ [chip.key]: null })}
            className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs hover:bg-accent"
          >
            {chip.label}
            <X className="size-3" />
          </button>
        ))}
        <div className="relative ms-auto w-full sm:w-56">
          <Search className="pointer-events-none absolute top-1/2 start-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            size="sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("money.transactions.search")}
            aria-label={t("money.transactions.searchLabel")}
            className="ps-7"
          />
        </div>
      </div>

      {page.items.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title={emptyTitle ?? (filters.q || activeChips.length ? t("money.transactions.empty.filtered") : t("money.transactions.empty.period"))}
          description={emptyDescription ?? (filters.q || activeChips.length ? t("money.transactions.empty.tryAnother") : t("money.transactions.empty.addHint"))}
          action={
            canWrite ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => openAddTransaction(addType)}>
                  <Plus className="size-3.5" /> {t("money.transactions.add")}
                </Button>
                <Button size="sm" variant="outline" onClick={() => router.push("/capture?mode=screenshot")}>
                  <Sparkles className="size-3.5" /> {t("money.transactions.empty.scan")}
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm md:min-w-[860px]">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th className="hidden w-28 md:table-cell">{t("money.transactions.table.date")}</th>
                <th>{t("money.transactions.table.description")}</th>
                <th className="hidden w-40 md:table-cell">{t("money.transactions.table.account")}</th>
                {isBusiness && <th className="hidden w-36 lg:table-cell">{t("money.transactions.table.project")}</th>}
                <th className="w-36 text-end!">{t("money.transactions.table.amount")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {page.items.map((tx) => (
                <Row key={tx.id} tx={tx} isBusiness={isBusiness} onOpen={() => setSelected(tx.id)} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="tabular-nums">
            {t("money.transactions.pagination.range", {
              start: (page.page - 1) * page.pageSize + 1,
              end: Math.min(page.total, page.page * page.pageSize),
              total: page.total.toLocaleString(latinDigitsLocale(locale)),
            })}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="xs" disabled={page.page <= 1} onClick={() => update({ page: String(page.page - 1) }, false)}>
              <ChevronLeft className="size-3.5 rtl:rotate-180" /> {t("money.transactions.pagination.previous")}
            </Button>
            <Button variant="outline" size="xs" disabled={page.page >= pages} onClick={() => update({ page: String(page.page + 1) }, false)}>
              {t("money.transactions.pagination.next")} <ChevronRight className="size-3.5 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      )}

      <TransactionDetailDrawer
        id={selected}
        onClose={() => {
          setSelected(null);
          if (searchParams.has("open")) update({ open: null }, false);
        }}
      />
    </div>
  );
}

function Row({ tx, isBusiness, onOpen }: { tx: TransactionListItem; isBusiness: boolean; onOpen: () => void }) {
  const { money, dateLocale } = useApp();
  const { t, locale: uiLocale } = useLocale();
  const incoming = tx.type !== "transfer" && tx.direction === "in";
  const title =
    tx.type === "transfer"
      ? transferLabel(tx.accountName ?? "?", tx.toAccountName ?? "?", uiLocale)
      : (tx.counterpartyName ?? tx.merchant ?? tx.description ?? t(`money.transactions.typeLabels.${tx.type}` as never));
  const secondary = tx.type === "transfer" ? tx.description : tx.counterpartyName || tx.merchant ? tx.description : null;
  const foreign = tx.baseCurrency && tx.currency !== tx.baseCurrency;
  // Income is entered per profit month, so it shows the month and year, not a day.
  const when = tx.type === "income" ? formatMonth(monthKey(tx.date), dateLocale, true) : formatDay(tx.date, "medium", dateLocale);

  return (
    <tr onClick={onOpen} className="cursor-pointer transition-colors hover:bg-accent/40 [&>td]:px-3 [&>td]:py-2">
      <td className="hidden whitespace-nowrap text-xs tabular-nums text-muted-foreground md:table-cell">{when}</td>
      <td className="max-w-0">
        <p className="text-xs tabular-nums text-muted-foreground md:hidden">
          {when} · {tx.accountName}
        </p>
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium">{title}</span>
          {tx.categoryName ? (
            <CategoryChip name={tx.categoryName} icon={tx.categoryIcon} />
          ) : ["expense", "income"].includes(tx.type) && tx.status === "posted" ? (
            <span className="shrink-0 rounded-md border border-dashed border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {t("money.transactions.filters.uncategorized")}
            </span>
          ) : (
            tx.type !== "expense" &&
            tx.type !== "income" && (
              <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {t(`money.transactions.typeLabels.${tx.type}` as never)}
              </span>
            )
          )}
          {tx.status !== "posted" && <StatusBadge status={tx.status} label={t(`money.transactions.statuses.${tx.status}` as never)} />}
          {tx.attachmentFileId && <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />}
          {tx.aiConfidence && tx.status !== "posted" && <ConfidenceMeter value={tx.aiConfidence.overall} className="hidden sm:inline-flex" />}
        </div>
        {secondary && <p className="truncate text-xs text-muted-foreground">{secondary}</p>}
      </td>
      <td className="hidden max-w-0 truncate text-xs text-muted-foreground md:table-cell">
        {tx.type === "transfer" ? t("money.transactions.table.transfer") : tx.accountName}
      </td>
      {isBusiness && <td className="hidden max-w-0 truncate text-xs text-muted-foreground lg:table-cell">{tx.projectName ?? "—"}</td>}
      <td className="text-end">
        <div className={cn("font-medium tabular-nums", incoming && "text-money-in")}>
          {tx.type === "transfer" ? money(tx.amount, tx.currency) : money(incoming ? tx.amount : -tx.amount, tx.currency, { signed: incoming })}
        </div>
        {foreign && tx.baseAmount !== null && (
          <div className="text-[11px] text-muted-foreground tabular-nums">≈ {money(tx.baseAmount, tx.baseCurrency ?? undefined)}</div>
        )}
      </td>
    </tr>
  );
}
