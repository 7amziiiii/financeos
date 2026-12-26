"use client";

import { latinDigitsLocale, parseMoneyInput, SELECTABLE_CURRENCIES, today } from "@financeos/core";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { ExchangeRate } from "@/lib/api/types";
import { formatDateTime, formatDay, titleFromKind } from "@/lib/format";
import { formatDate, formatNumber, isolateText, type Locale } from "@/lib/i18n";
import { en } from "@/lib/i18n/messages/en";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { latinDigits } from "./digits";
import { SettingsCard } from "./settings-page";

export function CurrencySettings({ rates }: { rates: ExchangeRate[] }) {
  const { locale, t } = useLocale();
  const { workspace, canManage } = useApp();
  const router = useRouter();
  const id = useId();
  const [from, setFrom] = useState("USD");
  const [rate, setRate] = useState("");
  const [date, setDate] = useState(today(workspace.timezone));
  const [busy, setBusy] = useState(false);

  // The newest rate per pair, then history.
  const latest = new Map<string, ExchangeRate>();
  for (const r of rates) {
    const key = `${r.fromCurrency}→${r.toCurrency}`;
    const current = latest.get(key);
    if (!current || r.date > current.date) latest.set(key, r);
  }

  const add = async () => {
    setBusy(true);
    try {
      await clientApi("/exchange-rates", {
        method: "POST",
        body: { fromCurrency: from, toCurrency: workspace.baseCurrency, rate: latinDigits(rate).trim(), date },
      });
      toast.success(
        t("settingsDetail.rateSaved", {
          from: isolateText(from),
          rate: isolateText(rate),
          currency: isolateText(workspace.baseCurrency),
          date: formatDay(date, "medium", locale === "en" ? "en-GB" : locale),
        }),
      );
      setRate("");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: ExchangeRate) => {
    try {
      await clientApi(`/exchange-rates/${row.id}`, { method: "DELETE" });
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <SettingsCard
        title={t("settingsDetail.reportingCurrency", { currency: isolateText(workspace.baseCurrency) })}
        description={t("settingsDetail.reportingCurrencyDescription")}
      >
        <ul className="divide-y divide-border">
          {[...latest.values()].map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>
                1 {row.fromCurrency} ={" "}
                <span className="font-medium tabular-nums">{Number(row.rate).toLocaleString(latinDigitsLocale(locale), { maximumFractionDigits: 6 })}</span>{" "}
                {row.toCurrency}
              </span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {t("settingsDetail.from")} {formatDay(row.date, "medium", locale === "en" ? "en-GB" : locale)}
                {row.source === "seed" && <Badge variant="warning">{t("settingsDetail.starterRate")}</Badge>}
              </span>
            </li>
          ))}
        </ul>
      </SettingsCard>
      {canManage && (
        <SettingsCard
          title={t("settingsDetail.addRate")}
          description={t("settingsDetail.addRateDescription")}
          footer={
            <Button size="sm" loading={busy} disabled={!rate} onClick={() => void add()}>
              <Plus className="size-3.5" /> {t("settingsDetail.saveRate")}
            </Button>
          }
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>{t("settingsDetail.oneUnit")}</Label>
              <Select value={from} onValueChange={(v) => typeof v === "string" && setFrom(v)}>
                <SelectTrigger>
                  <SelectValue>{from}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {SELECTABLE_CURRENCIES.filter((c) => c !== workspace.baseCurrency).map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-rate`}>{t("settingsDetail.rateEquals", { currency: isolateText(workspace.baseCurrency) })}</Label>
              <Input id={`${id}-rate`} inputMode="decimal" placeholder="122.50" value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-date`}>{t("settingsDetail.from")}</Label>
              <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
        </SettingsCard>
      )}
      <SettingsCard title={t("settingsDetail.history")}>
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="[&>th]:py-1.5 [&>th]:text-start [&>th]:font-medium">
                <th>{t("settingsDetail.pair")}</th>
                <th>{t("settingsDetail.rate")}</th>
                <th>{t("settingsDetail.from")}</th>
                <th>{t("settingsDetail.source")}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rates.map((row) => (
                <tr key={row.id} className="[&>td]:py-1.5">
                  <td>
                    {row.fromCurrency} → {row.toCurrency}
                  </td>
                  <td className="tabular-nums">{Number(row.rate).toLocaleString(latinDigitsLocale(locale), { maximumFractionDigits: 6 })}</td>
                  <td className="text-muted-foreground">{formatDay(row.date, "medium", locale === "en" ? "en-GB" : locale)}</td>
                  <td className="text-muted-foreground capitalize">{t(`settingsDetail.rateSources.${row.source}`)}</td>
                  <td className="text-end">
                    {canManage && (
                      <Button size="icon-xs" variant="ghost" aria-label={t("settingsDetail.deleteRate")} onClick={() => void remove(row)}>
                        <Trash2 />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SettingsCard>
    </>
  );
}

type AiStatus = {
  configured: boolean;
  provider: string;
  model: string | null;
  enabled: boolean;
  budget: number | null;
  spentThisMonth: number;
  /** Present when the installation bills for AI in credits. */
  credits?: { allowance: number; remainingAllowance: number; balance: number; remaining: number; periodEnd: string } | null;
};

const PROVIDER_NAMES: Record<string, string> = {
  anthropic: "Anthropic Claude",
  deepseek: "DeepSeek",
  openai: "OpenAI",
  gemini: "Google Gemini",
  openrouter: "OpenRouter",
  groq: "Groq",
  mistral: "Mistral",
  xai: "xAI Grok",
  qwen: "Qwen",
  moonshot: "Kimi",
  together: "Together AI",
};

export function AiSettings({
  status,
  usage,
}: {
  status: AiStatus | null;
  usage: { totals?: { calls: number; costUsd: number | string; inputTokens?: number; outputTokens?: number } } | null;
}) {
  const { locale, t } = useLocale();
  const { workspace, canManage, me } = useApp();
  const router = useRouter();
  const [enabled, setEnabled] = useState(workspace.settings.aiEnabled !== false);
  const [autoPost, setAutoPost] = useState(Boolean(workspace.settings.autoPostHighConfidence));
  const [autoSubs, setAutoSubs] = useState(Boolean(workspace.settings.autoCreateDetectedSubscriptions));
  const [budget, setBudget] = useState(workspace.settings.aiMonthlyBudgetUsd?.toString() ?? "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const cents = budget.trim() ? parseMoneyInput(latinDigits(budget), "USD") : undefined;
    // An unreadable cap would be sent as "no cap".
    if (cents === null) return toast.error(t("integrations.connectionForm.enterANumber"));
    const cap = cents === undefined ? null : cents / 100;
    setBusy(true);
    try {
      await clientApi("/workspaces/current", {
        method: "PATCH",
        body: {
          settings: {
            aiEnabled: enabled,
            autoPostHighConfidence: autoPost,
            autoCreateDetectedSubscriptions: autoSubs,
            aiMonthlyBudgetUsd: cap,
          },
        },
      });
      toast.success(t("settingsDetail.aiSaved"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SettingsCard title={t("settingsDetail.provider")}>
        {status ? (
          <p className="text-sm">
            {status.configured ? (
              <>
                {t("settingsDetail.aiUsing", {
                  model: isolateText(status.model ?? ""),
                  provider: isolateText(
                    status.provider === "custom"
                      ? t("settingsDetail.aiCustomEndpoint")
                      : status.provider === "ollama" || status.provider === "lmstudio"
                        ? t("settingsDetail.localProvider", { provider: status.provider === "ollama" ? "Ollama" : "LM Studio" })
                        : (PROVIDER_NAMES[status.provider] ?? status.provider),
                  ),
                  spent: status.budget
                    ? t("settingsDetail.aiSpendLimit", {
                        spent: isolateText(`$${Number(status.spentThisMonth).toFixed(2)}`),
                        budget: isolateText(`$${status.budget}`),
                      })
                    : isolateText(`$${Number(status.spentThisMonth).toFixed(2)}`),
                })}
                {status.credits && (
                  <>
                    {" "}
                    {t("settingsDetail.aiCreditsLeft")} <span className="font-medium tabular-nums">{formatNumber(status.credits.remaining, locale)}</span>{" "}
                    <Link href="/settings/billing" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
                      {t("settingsDetail.planBilling")}
                    </Link>
                    .
                  </>
                )}
              </>
            ) : (
              t("settingsDetail.aiNoProvider")
            )}{" "}
            <span className="text-muted-foreground">
              {t("settingsDetail.aiProviderScope")}{" "}
              {me.user.isAdmin ? (
                <Link href="/admin/ai" className="underline underline-offset-2 hover:text-foreground">
                  {t("settingsDetail.adminAi")}
                </Link>
              ) : (
                t("settingsDetail.aiProviderAdmin")
              )}
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{t("settingsDetail.aiStatusUnavailable")}</p>
        )}
        {usage?.totals && (
          <p className="text-xs text-muted-foreground">
            {t("settingsDetail.aiUsage", { calls: usage.totals.calls, cost: isolateText(`$${Number(usage.totals.costUsd).toFixed(2)}`) })}
          </p>
        )}
      </SettingsCard>
      <SettingsCard
        title={t("settingsDetail.aiBehaviour")}
        description={t("settingsDetail.aiBehaviourDescription")}
        footer={
          canManage ? (
            <Button size="sm" loading={busy} onClick={() => void save()}>
              {t("settingsDetail.save")}
            </Button>
          ) : undefined
        }
      >
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
          <span>
            {t("settingsDetail.useAi")}
            <span className="block text-xs text-muted-foreground">{t("settingsDetail.useAiDescription")}</span>
          </span>
          <Switch checked={enabled} onCheckedChange={setEnabled} disabled={!canManage} />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
          <span>
            {t("settingsDetail.autoPost")}
            <span className="block text-xs text-muted-foreground">{t("settingsDetail.autoPostDescription")}</span>
          </span>
          <Switch checked={autoPost} onCheckedChange={setAutoPost} disabled={!canManage} />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
          <span>
            {t("settingsDetail.autoSubscriptions")}
            <span className="block text-xs text-muted-foreground">{t("settingsDetail.autoSubscriptionsDescription")}</span>
          </span>
          <Switch checked={autoSubs} onCheckedChange={setAutoSubs} disabled={!canManage} />
        </label>
        <div className="space-y-1">
          <Label htmlFor="ai-budget">{status?.credits ? t("settingsDetail.monthlyAiCap") : t("settingsDetail.monthlyAiBudget")}</Label>
          <Input
            id="ai-budget"
            inputMode="decimal"
            placeholder={status?.credits ? t("settingsDetail.noCap") : t("settingsDetail.serverDefault")}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            disabled={!canManage}
            className="max-w-40"
          />
          <p className="text-xs text-muted-foreground">
            {status?.credits ? t("settingsDetail.monthlyAiCapDescription") : t("settingsDetail.monthlyAiBudgetDescription")}
          </p>
        </div>
      </SettingsCard>
    </>
  );
}

/** "account.updated" → "Account updated"; other languages name the record and the action from the catalog. */
function auditLabel(action: string, locale: Locale, t: ReturnType<typeof useLocale>["t"]) {
  const [entity = "", verb = ""] = action.split(".");
  if (locale !== "en" && Object.hasOwn(en.settingsDetail.auditEntities, entity) && Object.hasOwn(en.settingsDetail.auditActions, verb)) {
    return t("settingsDetail.auditEntry", {
      entity: t(`settingsDetail.auditEntities.${entity as keyof typeof en.settingsDetail.auditEntities}`),
      action: t(`settingsDetail.auditActions.${verb as keyof typeof en.settingsDetail.auditActions}`),
    });
  }
  return titleFromKind(action.replace(".", " "));
}

type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorType: string;
  actorId: string | null;
  source: string | null;
  createdAt: string;
  before: unknown;
  after: unknown;
};

export function AuditLog({ page }: { page: { items: AuditRow[]; total: number; page: number; pageSize: number } }) {
  const { dateLocale } = useApp();
  const { locale, t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState<string | null>(null);
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const go = (next: number) => {
    const search = new URLSearchParams(params.toString());
    search.set("page", String(next));
    router.push(`${pathname}?${search}`);
  };

  return (
    <SettingsCard title={t("settingsDetail.auditTitle")} description={t("settingsDetail.auditDescription")}>
      <ul className="divide-y divide-border">
        {page.items.map((row) => (
          <li key={row.id} className="py-2">
            <button type="button" onClick={() => setOpen(open === row.id ? null : row.id)} className="flex w-full items-center gap-3 text-start">
              <span className="w-36 shrink-0 text-xs text-muted-foreground tabular-nums">
                {locale === "en"
                  ? formatDateTime(row.createdAt, dateLocale)
                  : formatDate(new Date(row.createdAt), locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">
                {auditLabel(row.action, locale, t)}
                {row.entityType === "transaction" && row.entityId && (
                  <a
                    href={`/transactions?ids=${row.entityId}&period=all_time`}
                    onClick={(e) => e.stopPropagation()}
                    className="ms-2 text-xs text-muted-foreground underline-offset-4 hover:underline"
                  >
                    {t("settingsDetail.view")}
                  </a>
                )}
              </span>
              <Badge variant="outline" className="capitalize">
                {row.actorType === "user" || row.actorType === "system" || row.actorType === "integration" || row.actorType === "ai" || row.actorType === "api"
                  ? t(`settingsDetail.actors.${row.actorType}`)
                  : row.actorType}
              </Badge>
            </button>
            {open === row.id && (
              <div className="mt-2 grid gap-2 text-[11px] sm:grid-cols-2">
                <pre dir="ltr" className="max-h-56 overflow-auto rounded-lg bg-muted/50 p-2">
                  {JSON.stringify(row.before, null, 2) ?? "—"}
                </pre>
                <pre dir="ltr" className="max-h-56 overflow-auto rounded-lg bg-muted/50 p-2">
                  {JSON.stringify(row.after, null, 2) ?? "—"}
                </pre>
              </div>
            )}
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="flex items-center justify-end gap-1">
          <Button size="xs" variant="outline" aria-label={t("settingsDetail.previousPage")} disabled={page.page <= 1} onClick={() => go(page.page - 1)}>
            <ChevronLeft className="size-3.5 rtl:rotate-180" />
          </Button>
          <span className="px-2 text-xs text-muted-foreground tabular-nums">
            {page.page} / {pages}
          </span>
          <Button size="xs" variant="outline" aria-label={t("settingsDetail.nextPage")} disabled={page.page >= pages} onClick={() => go(page.page + 1)}>
            <ChevronRight className="size-3.5 rtl:rotate-180" />
          </Button>
        </div>
      )}
    </SettingsCard>
  );
}
