"use client";

import { COMMON_CURRENCIES, minorToInput, parseMoneyInput } from "@financeos/core";
import { Repeat } from "lucide-react";
import { useId } from "react";
import { ConfidenceMeter } from "@/components/app/blocks";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { BillingCycle, SubscriptionSuggestion } from "@/lib/api/types/ai";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { Segmented, SourceTag } from "./shared";

export type SubscriptionDecision = "track" | "skip" | "later";

export type SubscriptionForm = {
  provider: string;
  planName: string;
  billingCycle: BillingCycle | "";
  nextRenewalDate: string;
  expiryDate: string;
  cancellationDeadline: string;
  autoRenew: boolean;
  renewalAmount: string;
  currency: string;
};

const CYCLES: Array<{ value: BillingCycle; label: MessageKey }> = [
  { value: "monthly", label: "ai.subscriptionCard.monthly" },
  { value: "quarterly", label: "ai.subscriptionCard.quarterly" },
  { value: "half_yearly", label: "ai.subscriptionCard.every6Months" },
  { value: "yearly", label: "ai.subscriptionCard.yearly" },
  { value: "custom", label: "ai.subscriptionCard.custom" },
];

export function subscriptionForm(suggestion: SubscriptionSuggestion | null, fallbackCurrency: string): SubscriptionForm {
  const currency = suggestion?.currency ?? fallbackCurrency;
  return {
    provider: suggestion?.provider ?? "",
    planName: suggestion?.planName ?? "",
    billingCycle: suggestion?.billingCycle ?? "",
    nextRenewalDate: suggestion?.nextRenewalDate ?? "",
    expiryDate: suggestion?.expiryDate ?? "",
    cancellationDeadline: suggestion?.cancellationDeadline ?? "",
    autoRenew: suggestion?.autoRenew ?? true,
    renewalAmount: suggestion?.renewalAmount ? minorToInput(suggestion.renewalAmount, currency) : "",
    currency,
  };
}

/** The confirm body's `subscription`: an object, null (declined), or undefined (decide later). */
export function subscriptionBody(
  decision: SubscriptionDecision,
  form: SubscriptionForm,
  t: ReturnType<typeof useLocale>["t"],
): { ok: true; value: Record<string, unknown> | null | undefined } | { ok: false; error: string } {
  if (decision === "later") return { ok: true, value: undefined };
  if (decision === "skip") return { ok: true, value: null };
  if (!form.provider.trim()) return { ok: false, error: t("ai.subscriptionCard.nameTheSubscriptionProvider") };
  if (!form.billingCycle) return { ok: false, error: t("ai.subscriptionCard.chooseHowOftenItRenews") };
  if (!form.nextRenewalDate) return { ok: false, error: t("ai.subscriptionCard.enterTheNextRenewalDate") };
  const renewalAmount = form.renewalAmount.trim() ? parseMoneyInput(form.renewalAmount, form.currency) : null;
  if (form.renewalAmount.trim() && !renewalAmount)
    return { ok: false, error: t("ai.subscriptionCard.enterTheRenewalAmountInCurrency", { currency: form.currency }) };
  return {
    ok: true,
    value: {
      provider: form.provider.trim(),
      planName: form.planName.trim() || null,
      billingCycle: form.billingCycle,
      nextRenewalDate: form.nextRenewalDate,
      expiryDate: form.expiryDate || null,
      cancellationDeadline: form.cancellationDeadline || null,
      autoRenew: form.autoRenew,
      ...(renewalAmount ? { renewalAmount } : {}),
    },
  };
}

export function SubscriptionCard({
  suggestion,
  decision,
  onDecision,
  form,
  onForm,
  disabled,
  error,
}: {
  suggestion: SubscriptionSuggestion | null;
  decision: SubscriptionDecision;
  onDecision: (decision: SubscriptionDecision) => void;
  form: SubscriptionForm;
  onForm: (form: SubscriptionForm) => void;
  disabled: boolean;
  error?: string | null;
}) {
  const { t } = useLocale();
  const id = useId();
  const cycleLabel = CYCLES.find((option) => option.value === form.billingCycle)?.label;
  const set = <K extends keyof SubscriptionForm>(key: K, value: SubscriptionForm[K]) => onForm({ ...form, [key]: value });
  return (
    <section className="space-y-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300">
          <Repeat className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {suggestion
              ? t("ai.subscriptionCard.looksLikeASubscriptionProvider", { provider: suggestion.provider })
              : t("ai.subscriptionCard.trackThisAsASubscription")}
          </p>
          <p className="text-xs text-muted-foreground">{t("ai.subscriptionCard.trackingAddsRenewalRemindersAndLinksThis")}</p>
        </div>
        {suggestion && (
          <span className="flex shrink-0 items-center gap-1.5">
            <SourceTag source={suggestion.source === "ai" ? "ai" : "parser"} />
            <ConfidenceMeter value={suggestion.confidence} />
          </span>
        )}
      </div>

      <Segmented
        value={decision}
        onChange={onDecision}
        label={t("ai.subscriptionCard.subscription")}
        items={[
          { value: "track", label: t("ai.subscriptionCard.trackIt") },
          { value: "skip", label: t("ai.subscriptionCard.notASubscription") },
          { value: "later", label: t("ai.subscriptionCard.decideLater") },
        ]}
      />
      {decision === "later" && <p className="text-xs text-muted-foreground">{t("ai.subscriptionCard.itWillWaitInTheAiInbox")}</p>}

      {decision === "track" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor={`${id}-provider`} className="text-xs">
              {t("ai.subscriptionCard.provider")}
            </Label>
            <Input
              id={`${id}-provider`}
              value={form.provider}
              disabled={disabled}
              onChange={(e) => set("provider", e.target.value)}
              placeholder={t("ai.subscriptionCard.netflixChatgpt")}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-plan`} className="text-xs">
              {t("ai.subscriptionCard.plan")}
            </Label>
            <Input
              id={`${id}-plan`}
              value={form.planName}
              disabled={disabled}
              onChange={(e) => set("planName", e.target.value)}
              placeholder={t("ai.subscriptionCard.standardPlus")}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-cycle`} className="text-xs">
              {t("ai.subscriptionCard.renews")}
            </Label>
            <Select
              value={form.billingCycle || null}
              disabled={disabled}
              onValueChange={(v) => typeof v === "string" && set("billingCycle", v as BillingCycle)}
            >
              <SelectTrigger id={`${id}-cycle`}>
                <SelectValue>{t(cycleLabel ?? "ai.subscriptionCard.choose")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CYCLES.map((cycle) => (
                  <SelectItem key={cycle.value} value={cycle.value}>
                    {t(cycle.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-next`} className="text-xs">
              {t("ai.subscriptionCard.nextRenewal")}
              {suggestion?.renewalDateEstimated && form.nextRenewalDate === suggestion.nextRenewalDate && (
                <span className="ms-1 font-normal text-amber-600 dark:text-amber-400">· {t("ai.subscriptionCard.estimate")}</span>
              )}
            </Label>
            <Input id={`${id}-next`} type="date" value={form.nextRenewalDate} disabled={disabled} onChange={(e) => set("nextRenewalDate", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-amount`} className="text-xs">
              {t("ai.subscriptionCard.renewalAmount")}
            </Label>
            <div className="grid grid-cols-[1fr_5.5rem] gap-2">
              <Input
                id={`${id}-amount`}
                inputMode="decimal"
                value={form.renewalAmount}
                disabled={disabled}
                placeholder={t("ai.subscriptionCard.sameAsThisPayment")}
                onChange={(e) => set("renewalAmount", e.target.value)}
                className="tabular-nums"
              />
              <Select value={form.currency} disabled={disabled} onValueChange={(v) => typeof v === "string" && set("currency", v)}>
                <SelectTrigger aria-label={t("ai.subscriptionCard.renewalCurrency")} className="min-w-0">
                  <SelectValue>{form.currency}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {[...new Set([form.currency, ...COMMON_CURRENCIES])].map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 self-end rounded-lg border border-border bg-background px-3 py-2">
            <Label htmlFor={`${id}-auto`} className="font-normal">
              {t("ai.subscriptionCard.renewsAutomatically")}
            </Label>
            <Switch id={`${id}-auto`} checked={form.autoRenew} disabled={disabled} onCheckedChange={(checked) => set("autoRenew", checked)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-expiry`} className="text-xs">
              {t("ai.subscriptionCard.accessEnds")}
            </Label>
            <Input id={`${id}-expiry`} type="date" value={form.expiryDate} disabled={disabled} onChange={(e) => set("expiryDate", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-cancel`} className="text-xs">
              {t("ai.subscriptionCard.cancelBy")}
            </Label>
            <Input
              id={`${id}-cancel`}
              type="date"
              value={form.cancellationDeadline}
              disabled={disabled}
              onChange={(e) => set("cancellationDeadline", e.target.value)}
            />
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      )}
    </section>
  );
}
