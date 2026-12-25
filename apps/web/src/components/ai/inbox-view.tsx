"use client";

import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCheck,
  ChevronRight,
  Copy,
  FileWarning,
  Inbox,
  type LucideIcon,
  PlugZap,
  Repeat,
  Sparkles,
  Tags,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { ConfidenceMeter, EmptyNote, EmptyState, Section, StatCard, type Tone } from "@/components/app/blocks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Category, Project } from "@/lib/api/types";
import type { AiStatusView, BulkResult, InboxView as InboxData, InboxDraftView, InboxShow, InboxStatus, UncategorizedView } from "@/lib/api/types/ai";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { InboxItemCard, KIND_GROUPS } from "./inbox-items";
import { CAPTURE_KIND, Segmented, SourceTag, transactionsHref } from "./shared";

const TILES: Array<{ show: InboxShow; label: MessageKey; key: keyof InboxData["summary"]; icon: LucideIcon; tone: Tone; hint: MessageKey }> = [
  { show: "drafts", label: "ai.inboxView.needsReview", key: "needsReview", icon: FileWarning, tone: "warn", hint: "ai.inboxView.draftsPending" },
  { show: "uncategorized", label: "ai.inboxView.uncategorized", key: "uncategorized", icon: Tags, tone: "info", hint: "ai.inboxView.last90Days" },
  { show: "duplicates", label: "ai.inboxView.duplicates", key: "duplicates", icon: Copy, tone: "danger", hint: "ai.inboxView.possibleDoubles" },
  { show: "recurring", label: "ai.inboxView.recurring", key: "recurring", icon: Repeat, tone: "info", hint: "ai.inboxView.notTrackedYet" },
  { show: "anomalies", label: "ai.inboxView.anomalies", key: "anomalies", icon: TrendingUp, tone: "warn", hint: "ai.inboxView.unusualSpending" },
  { show: "integrations", label: "ai.inboxView.integrations", key: "integrationErrors", icon: PlugZap, tone: "danger", hint: "ai.inboxView.needAttention" },
  { show: "warnings", label: "ai.inboxView.warnings", key: "warnings", icon: AlertTriangle, tone: "warn", hint: "ai.inboxView.budgetsRenewals" },
];

const MISSING_LABELS: Partial<Record<string, MessageKey>> = {
  amount: "ai.inboxView.missingAmount",
  date: "ai.inboxView.missingDate",
  type: "ai.inboxView.missingType",
  account: "ai.inboxView.missingAccount",
};

const STATUSES: Array<{ value: InboxStatus; label: MessageKey }> = [
  { value: "open", label: "ai.inboxView.open" },
  { value: "snoozed", label: "ai.inboxView.snoozed" },
  { value: "resolved", label: "ai.inboxView.done" },
  { value: "dismissed", label: "ai.inboxView.dismissed" },
];

const SHOW_GROUPS: Partial<Record<InboxShow, string>> = {
  duplicates: "duplicates",
  recurring: "recurring",
  anomalies: "anomalies",
  integrations: "integrations",
  warnings: "warnings",
};

function inboxHref(show: InboxShow, status: InboxStatus) {
  const params = new URLSearchParams();
  if (show !== "all") params.set("show", show);
  if (status !== "open") params.set("status", status);
  const query = params.toString();
  return `/ai/inbox${query ? `?${query}` : ""}`;
}

/**
 * The AI Inbox: every decision waiting on a person. Summary tiles filter the
 * page; each item carries its evidence and the actions that settle it.
 */
export function InboxView({
  inbox,
  uncategorized,
  categories,
  projects,
  aiStatus,
  show,
  status,
}: {
  inbox: InboxData;
  uncategorized: UncategorizedView | null;
  categories: Category[];
  projects: Project[];
  aiStatus: AiStatusView | null;
  show: InboxShow;
  status: InboxStatus;
}) {
  const { t } = useLocale();
  const router = useRouter();
  const summary = inbox.summary;
  const total = Object.values(summary).reduce((sum, value) => sum + value, 0);
  const showDrafts = status === "open" && (show === "all" || show === "drafts");
  const showUncategorized = status === "open" && (show === "all" || show === "uncategorized");
  const groups = KIND_GROUPS.filter((group) => show === "all" || SHOW_GROUPS[show] === group.id)
    .map((group) => ({ ...group, items: inbox.items.filter((item) => group.kinds.includes(item.kind)) }))
    .filter((group) => group.items.length);
  const nothingHere = !groups.length && (!showDrafts || !inbox.drafts.length) && (!showUncategorized || !uncategorized?.items.length);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">{t("ai.inboxView.aiInbox")}</h1>
          <p className="text-sm text-muted-foreground">{t("ai.inboxView.draftsToConfirmSpendingToCategoriseAnd")}</p>
        </div>
        <Button size="sm" render={<Link href="/capture" />}>
          <Camera className="size-3.5" />
          {t("ai.inboxView.capture")}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {TILES.map((tile) => {
          const active = show === tile.show;
          const value = summary[tile.key];
          return (
            <div key={tile.show} className={cn("rounded-xl", active && "ring-2 ring-primary ring-offset-2 ring-offset-background")}>
              <StatCard
                icon={tile.icon}
                label={t(tile.label)}
                value={value}
                hint={t(tile.hint)}
                tone={value ? tile.tone : "default"}
                href={active ? inboxHref("all", status) : inboxHref(tile.show, "open")}
                valueClassName={value ? undefined : "text-muted-foreground"}
              />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          value={status}
          onChange={(next) => router.push(inboxHref(show, next), { scroll: false })}
          items={STATUSES.map((option) => ({ ...option, label: t(option.label) }))}
          label={t("ai.inboxView.status")}
        />
        {show !== "all" && (
          <Button size="xs" variant="ghost" render={<Link href={inboxHref("all", status)} />}>
            {t("ai.inboxView.showEverything")}
          </Button>
        )}
      </div>

      {total === 0 && status === "open" && show === "all" ? (
        <EmptyState
          icon={CheckCheck}
          title={t("ai.inboxView.youreAllCaughtUp")}
          description={t("ai.inboxView.capturedDraftsUncategorisedSpendingPossibleDuplicatesRecurring")}
          action={
            <Button size="sm" render={<Link href="/capture" />}>
              <Camera className="size-3.5" />
              {t("ai.inboxView.captureAPayment")}
            </Button>
          }
        />
      ) : nothingHere ? (
        <EmptyState
          icon={Inbox}
          title={
            status === "open"
              ? t("ai.inboxView.nothingHereRightNow")
              : t("ai.inboxView.noStatusItems", { status: t(STATUSES.find((s) => s.value === status)?.label ?? "ai.inboxView.open").toLowerCase() })
          }
          description={status === "open" ? t("ai.inboxView.thisFilterIsClearOtherTilesMay") : t("ai.inboxView.itemsYouSnoozeFinishOrDismissAre")}
          action={
            <Button size="sm" variant="outline" render={<Link href={inboxHref("all", "open")} />}>
              {t("ai.inboxView.backToTheOpenInbox")}
            </Button>
          }
        />
      ) : null}

      {showDrafts && inbox.drafts.length > 0 && <DraftsSection drafts={inbox.drafts} total={summary.needsReview} />}
      {showUncategorized && uncategorized && uncategorized.items.length > 0 && (
        <UncategorizedSection
          initial={uncategorized}
          categories={categories}
          projects={projects}
          aiAvailable={aiStatus?.available ?? false}
          total={summary.uncategorized}
        />
      )}

      {groups.map((group) => (
        <Section key={group.id} title={t(group.title)} hint={t(group.hint)}>
          <ul className="flex flex-col gap-2">
            {group.items.map((item) => (
              <InboxItemCard key={item.id} item={item} categories={categories} />
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}

function DraftsSection({ drafts, total }: { drafts: InboxDraftView[]; total: number }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { money, canWrite } = useApp();
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const allSelected = selected.length === drafts.length && drafts.length > 0;

  const post = async () => {
    setBusy(true);
    try {
      const result = await clientApi<BulkResult>("/transactions/bulk", { method: "POST", body: { ids: selected, action: "post" } });
      const posted = result.changed ?? 0;
      if (posted) toast.success(t("ai.inboxView.countPostedToTheLedger", { count: posted }));
      if (result.failures.length) {
        toast.warning(t("ai.inboxView.countStillNeedPluralDetails", { count: result.failures.length, plural: result.failures.length === 1 ? "s" : "" }), {
          description: result.failures[0]?.message,
        });
      }
      setSelected([]);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title={t("ai.inboxView.draftsToReview")}
      hint={
        total > drafts.length
          ? t("ai.inboxView.theLatestCountOfTotal", { count: drafts.length, total: total })
          : t("ai.inboxView.suggestedByCapturesImportsAndRulesTheyre")
      }
      href="/transactions?status=draft,pending&period=all_time"
      linkLabel={t("ai.inboxView.allDrafts")}
      actions={
        canWrite && selected.length > 0 ? (
          <Button size="xs" loading={busy} onClick={() => void post()}>
            {t("ai.inboxView.post", { count: selected.length })}
          </Button>
        ) : undefined
      }
    >
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="[&>th]:px-1 [&>th]:pb-2 [&>th]:text-start [&>th]:font-medium">
              {canWrite && (
                <th className="w-6">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={(checked) => setSelected(checked ? drafts.map((d) => d.id) : [])}
                    aria-label={t("ai.inboxView.selectAllDrafts")}
                  />
                </th>
              )}
              <th>{t("ai.inboxView.what")}</th>
              <th className="text-end!">{t("ai.inboxView.amount")}</th>
              <th>{t("ai.inboxView.needs")}</th>
              <th className="w-24">{t("ai.inboxView.confidence")}</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {drafts.map((draft) => {
              const href = draft.captureId ? `/capture/${draft.captureId}?from=inbox` : transactionsHref([draft.id]);
              const Icon = (draft.source in CAPTURE_KIND ? CAPTURE_KIND[draft.source as keyof typeof CAPTURE_KIND].icon : null) ?? FileWarning;
              return (
                <tr key={draft.id} className="[&>td]:px-1 [&>td]:py-2 align-top">
                  {canWrite && (
                    <td>
                      <Checkbox
                        checked={selected.includes(draft.id)}
                        onCheckedChange={(checked) => setSelected((current) => (checked ? [...current, draft.id] : current.filter((id) => id !== draft.id)))}
                        aria-label={t("ai.inboxView.selectDraft")}
                      />
                    </td>
                  )}
                  <td className="min-w-0">
                    <Link href={href} className="flex min-w-0 items-start gap-2 hover:underline-offset-4 [&:hover_.title]:underline">
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="title block truncate">{draft.merchant ?? draft.description ?? t(`money.transactions.typeLabels.${draft.type}`)}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {formatDay(draft.date, "medium", locale)} · {draft.accountName ?? t("ai.inboxView.noAccount")} ·{" "}
                          {t(`money.transactions.sources.${draft.source}`)}
                          {draft.categoryName && ` · ${draft.categoryName}`}
                        </span>
                        {draft.reviewReason && <span className="block truncate text-xs text-amber-700 dark:text-amber-300">{draft.reviewReason}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className={cn("text-end tabular-nums whitespace-nowrap", draft.direction === "in" && draft.type !== "transfer" && "text-money-in")}>
                    {money(draft.amount, draft.currency)}
                  </td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {draft.missing.map((field) => {
                        const label = MISSING_LABELS[field];
                        return (
                          <Badge key={field} variant="error">
                            {label ? t(label) : field}
                          </Badge>
                        );
                      })}
                      {!draft.missing.length && <span className="text-xs text-muted-foreground">—</span>}
                    </span>
                  </td>
                  <td>{draft.confidence ? <ConfidenceMeter value={draft.confidence.overall} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                  <td>
                    <Link href={href} aria-label={t("ai.inboxView.review")}>
                      <ChevronRight className="size-4 text-muted-foreground rtl:rotate-180" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function UncategorizedSection({
  initial,
  categories,
  projects,
  aiAvailable,
  total,
}: {
  initial: UncategorizedView;
  categories: Category[];
  projects: Project[];
  aiAvailable: boolean;
  total: number;
}) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { money, canWrite, isBusiness } = useApp();
  const [data, setData] = useState(initial);
  const [choices, setChoices] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.items.flatMap((item) => (item.suggestion ? [[item.transaction.id, item.suggestion.categoryId]] : []))),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const unplaced = data.items.filter((item) => !item.suggestion).length;

  const options = useMemo(() => {
    const build = (kind: "expense" | "income") => {
      const list = categories.filter((c) => c.kind === kind && !c.archived);
      return list
        .filter((c) => !c.parentId)
        .flatMap((parent) => [{ ...parent, depth: 0 }, ...list.filter((c) => c.parentId === parent.id).map((c) => ({ ...c, depth: 1 }))]);
    };
    return { expense: build("expense"), income: build("income") };
  }, [categories]);

  const askAi = async () => {
    setBusy("ai");
    try {
      const next = await clientApi<UncategorizedView>("/inbox/uncategorized", { query: { suggest: true, limit: 50 } });
      setData(next);
      setAsked(true);
      setChoices((current) => {
        const merged = { ...current };
        for (const item of next.items) if (item.suggestion && !merged[item.transaction.id]) merged[item.transaction.id] = item.suggestion.categoryId;
        return merged;
      });
      if (!next.ai.used) toast.info(next.ai.reason ?? t("ai.inboxView.noAiSuggestionsThisTime"));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const apply = async (ids: string[]) => {
    const items = ids.flatMap((id) => {
      const categoryId = choices[id];
      if (!categoryId) return [];
      const item = data.items.find((i) => i.transaction.id === id);
      const projectId = item?.suggestion?.categoryId === categoryId && isBusiness ? item.suggestion.projectId : null;
      return [{ transactionId: id, categoryId, ...(projectId ? { projectId } : {}) }];
    });
    if (!items.length) return toast.error(t("ai.inboxView.chooseACategoryFirst"));
    setBusy(ids.length === 1 ? (ids[0] ?? "one") : "all");
    try {
      const result = await clientApi<BulkResult>("/inbox/uncategorized/apply", { method: "POST", body: { items } });
      const done = new Set(items.map((i) => i.transactionId).filter((id) => !result.failures.some((f) => f.transactionId === id)));
      setData((current) => ({ ...current, items: current.items.filter((i) => !done.has(i.transaction.id)), total: current.total - done.size }));
      toast.success(
        done.size === 1
          ? t("ai.inboxView.categorisedAndRememberedForThisMerchant")
          : t("ai.inboxView.countCategorisedMerchantsRemembered", { count: done.size }),
      );
      if (result.failures.length) toast.error(result.failures[0]?.message ?? t("ai.inboxView.someCouldntBeUpdated"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const ready = data.items.filter((item) => choices[item.transaction.id]).map((item) => item.transaction.id);

  return (
    <Section
      title={t("ai.inboxView.uncategorized")}
      hint={t("ai.inboxView.countPostedInTheLast90Days", { count: total })}
      href="/transactions?categoryId=none&period=last_90_days"
      linkLabel={t("ai.inboxView.openTransactions")}
      actions={
        canWrite ? (
          <span className="flex gap-1.5">
            {aiAvailable && unplaced > 0 && !asked && (
              <Button size="xs" variant="outline" loading={busy === "ai"} onClick={() => void askAi()}>
                <Sparkles className="size-3" />
                {t("ai.inboxView.suggest", { count: unplaced })}
              </Button>
            )}
            {ready.length > 0 && (
              <Button size="xs" loading={busy === "all"} onClick={() => void apply(ready)}>
                {t("ai.inboxView.applyCount", { count: ready.length })}
              </Button>
            )}
          </span>
        ) : undefined
      }
    >
      {data.items.length ? (
        <ul className="-mx-1 divide-y divide-border">
          {data.items.map((item) => {
            const transaction = item.transaction;
            const kind = transaction.type === "income" ? "income" : "expense";
            const choice = choices[transaction.id] ?? "";
            const list = options[kind];
            return (
              <li key={transaction.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1 py-2">
                <Link href={transactionsHref([transaction.id])} className="min-w-0 flex-1 basis-56">
                  <span className="block truncate text-sm hover:underline">
                    {transaction.merchant ?? transaction.description ?? t(`money.transactions.typeLabels.${transaction.type}`)}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatDay(transaction.date, "medium", locale)} · {transaction.accountName ?? "—"}
                  </span>
                </Link>
                <span className={cn("w-28 text-end text-sm tabular-nums", transaction.direction === "in" && "text-money-in")}>
                  {money(transaction.amount, transaction.currency)}
                </span>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <Select
                    value={choice || null}
                    disabled={!canWrite}
                    onValueChange={(v) => typeof v === "string" && setChoices((current) => ({ ...current, [transaction.id]: v }))}
                  >
                    <SelectTrigger className="sm:w-52" aria-label={t("ai.inboxView.category")}>
                      <SelectValue>{list.find((c) => c.id === choice)?.name ?? t("ai.inboxView.chooseACategory")}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {list.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          <span className={cn(c.depth === 1 && "ps-4 text-muted-foreground")}>{c.name}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {canWrite && (
                    <Button size="xs" variant="outline" disabled={!choice} loading={busy === transaction.id} onClick={() => void apply([transaction.id])}>
                      {t("ai.inboxView.apply")}
                    </Button>
                  )}
                </div>
                {item.suggestion && choice === item.suggestion.categoryId && (
                  <span className="flex w-full items-center gap-1.5 sm:w-auto">
                    <SourceTag source={item.suggestion.source} />
                    <ConfidenceMeter value={item.suggestion.confidence} />
                    {item.suggestion.projectName && isBusiness && projects.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <ArrowRight className="size-3 rtl:rotate-180" /> {item.suggestion.projectName}
                      </span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyNote>{t("ai.inboxView.everythingRecentHasACategory")}</EmptyNote>
      )}
    </Section>
  );
}
