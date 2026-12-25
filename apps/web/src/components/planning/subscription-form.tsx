"use client";

import { addDays, addMonths, addYears, COMMON_CURRENCIES, formatDay, INTERVAL_UNITS, type IntervalUnit, minorToInput, parseMoneyInput, today } from "@financeos/core";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { type Attachment, AttachmentField, discardNewAttachments } from "@/components/app/attachment-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { BillingCycle, SubscriptionDetail, SubscriptionView } from "@/lib/api/types/planning";
import { useLocale } from "@/lib/locale-context";
import type { MessageKey } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { invalidateApiCache, useApi } from "@/lib/use-api";
import { accountOptions, categoryOptions, Field, FormError, fromOption, NONE, OptionSelect, projectOptions, ReminderOffsetsField, useCatalog } from "./shared";

const BILLING_CYCLES: BillingCycle[] = ["monthly", "quarterly", "half_yearly", "yearly", "custom"];

/** One cycle after `day`, for the next-renewal default. */
export function nextCycle(day: string, cycle: BillingCycle, count = 1, unit: IntervalUnit = "month"): string {
  if (cycle === "monthly") return addMonths(day, 1);
  if (cycle === "quarterly") return addMonths(day, 3);
  if (cycle === "half_yearly") return addMonths(day, 6);
  if (cycle === "yearly") return addYears(day, 1);
  if (unit === "day") return addDays(day, count);
  if (unit === "week") return addDays(day, count * 7);
  if (unit === "year") return addYears(day, count);
  return addMonths(day, count);
}

const QUICK = ["Netflix", "Spotify", "ChatGPT", "Claude", "Google One", "iCloud", "Canva", "Figma", "Notion", "GitHub", "Domain", "Hosting"];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this subscription; create when absent. */
  subscription?: SubscriptionView | SubscriptionDetail | null;
  onSaved?: (id: string) => void;
};

/** Every fact of a subscription: plan, money, every date, renewal behaviour, reminders. */
export function SubscriptionFormDialog({ open, onOpenChange, subscription, onSaved }: Props) {
  const id = useId();
  const router = useRouter();
  const { workspace, isBusiness } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const { accounts, categories, projects } = useCatalog({ projects: isBusiness });
  const editing = Boolean(subscription);

  const [provider, setProvider] = useState("");
  const [planName, setPlanName] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [intervalCount, setIntervalCount] = useState("1");
  const [intervalUnit, setIntervalUnit] = useState<IntervalUnit>("month");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [trialEndsOn, setTrialEndsOn] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [nextRenewalDate, setNextRenewalDate] = useState("");
  const [cancellationDeadline, setCancellationDeadline] = useState("");
  const [autoRenew, setAutoRenew] = useState(true);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [reminderOffsets, setReminderOffsets] = useState<number[] | null>(null);
  const [notes, setNotes] = useState("");
  const [recordPurchase, setRecordPurchase] = useState(false);
  const [purchaseAccountId, setPurchaseAccountId] = useState<string | null>(null);
  const [purchaseAmount, setPurchaseAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [renewalTouched, setRenewalTouched] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [attachmentTouched, setAttachmentTouched] = useState(false);
  const savedFile = useApi<Attachment>(open && subscription?.attachmentFileId ? `/files/${subscription.attachmentFileId}/info` : null);

  useEffect(() => {
    if (!open) return;
    const day = today(workspace.timezone);
    const s = subscription;
    setError(null);
    setProvider(s?.provider ?? "");
    setPlanName(s?.planName ?? "");
    setName(s && s.name !== `${s.provider}${s.planName ? ` ${s.planName}` : ""}` ? s.name : "");
    setAmount(s ? minorToInput(s.amount, s.currency) : "");
    setCurrency(s?.currency ?? workspace.baseCurrency);
    setBillingCycle(s?.billingCycle ?? "monthly");
    setIntervalCount(String(s?.intervalCount ?? 1));
    setIntervalUnit(s?.intervalUnit ?? "month");
    setPurchaseDate(s?.purchaseDate ?? (s ? "" : day));
    setStartDate(s?.startDate ?? day);
    setTrialEndsOn(s?.trialEndsOn ?? "");
    setExpiryDate(s?.expiryDate ?? "");
    setNextRenewalDate(s?.nextRenewalDate ?? (s ? "" : addMonths(day, 1)));
    setCancellationDeadline(s?.cancellationDeadline ?? "");
    setAutoRenew(s?.autoRenew ?? true);
    setAccountId(s?.accountId ?? null);
    setCategoryId(s?.categoryId ?? null);
    setProjectId(s?.projectId ?? null);
    setReminderOffsets(s?.reminderOffsets?.length ? s.reminderOffsets : null);
    setNotes(s?.notes ?? "");
    setRecordPurchase(false);
    setPurchaseAccountId(null);
    setPurchaseAmount("");
    setRenewalTouched(Boolean(s));
    setAttachments([]);
    setAttachmentTouched(false);
  }, [open, subscription, workspace.baseCurrency, workspace.timezone]);

  useEffect(() => {
    if (open && !attachmentTouched && savedFile.data) setAttachments([savedFile.data]);
  }, [open, attachmentTouched, savedFile.data]);

  // The saved file is still loading, so the attachment list is not known yet.
  const savedFileLoading = Boolean(subscription?.attachmentFileId && !savedFile.data && !savedFile.error && !attachmentTouched);

  const changeAttachments = (next: Attachment[]) => {
    setAttachments(next);
    setAttachmentTouched(true);
  };

  const close = (next: boolean) => {
    if (!next) discardNewAttachments(attachments);
    onOpenChange(next);
  };

  // Until the user picks one, the next renewal follows the start date and cycle.
  useEffect(() => {
    if (renewalTouched || !startDate) return;
    const from = trialEndsOn || startDate;
    setNextRenewalDate(trialEndsOn ? trialEndsOn : nextCycle(from, billingCycle, Number(intervalCount) || 1, intervalUnit));
  }, [startDate, trialEndsOn, billingCycle, intervalCount, intervalUnit, renewalTouched]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const amountMinor = parseMoneyInput(amount, currency);
    if (!amountMinor) return setError(t("subscriptionsUi.form.errors.amount"));
    if (!provider.trim()) return setError(t("subscriptionsUi.form.errors.provider"));
    if (!attachments.length && !savedFileLoading) return setError(t("subscriptionsUi.form.errors.attachment"));
    if (!nextRenewalDate && !editing) return setError(t("subscriptionsUi.form.errors.renewal"));
    const count = Number(intervalCount);
    if (billingCycle === "custom" && (!Number.isInteger(count) || count < 1)) return setError(t("subscriptionsUi.form.errors.customCount"));
    let purchase: { accountId: string | null; date: string; amount?: number } | null = null;
    if (!editing && recordPurchase) {
      const date = purchaseDate || startDate;
      const paid = purchaseAmount ? parseMoneyInput(purchaseAmount, currency) : null;
      if (purchaseAmount && !paid) return setError(t("subscriptionsUi.form.errors.purchaseAmount"));
      if (!(purchaseAccountId ?? accountId)) return setError(t("subscriptionsUi.form.errors.purchaseAccount"));
      purchase = { accountId: purchaseAccountId ?? accountId, date, ...(paid ? { amount: paid } : {}) };
    }
    const body = {
      provider: provider.trim(),
      planName: planName.trim() || null,
      ...(name.trim() ? { name: name.trim() } : {}),
      amount: amountMinor,
      currency,
      billingCycle,
      intervalCount: billingCycle === "custom" ? count : 1,
      intervalUnit: billingCycle === "custom" ? intervalUnit : null,
      purchaseDate: purchaseDate || null,
      startDate: startDate || purchaseDate || today(workspace.timezone),
      trialEndsOn: trialEndsOn || null,
      expiryDate: expiryDate || null,
      ...(nextRenewalDate ? { nextRenewalDate } : {}),
      cancellationDeadline: cancellationDeadline || null,
      autoRenew,
      accountId,
      categoryId,
      projectId: isBusiness ? projectId : null,
      reminderOffsets,
      notes: notes.trim() || null,
      ...(!editing || attachmentTouched ? { attachmentFileId: attachments[0]?.id ?? null } : {}),
      ...(purchase ? { recordPurchase: purchase } : {}),
    };
    setSaving(true);
    try {
      const saved = subscription
        ? await clientApi<SubscriptionDetail>(`/subscriptions/${subscription.id}`, { method: "PATCH", body })
        : await clientApi<SubscriptionDetail>("/subscriptions", { method: "POST", body });
      toast.success(subscription ? t("subscriptionsUi.form.updated") : t("subscriptionsUi.form.added", { name: saved.name }), {
        description: saved.nextRenewalDate ? t("subscriptionsUi.form.renewalToast", { date: formatDay(saved.nextRenewalDate, "medium", dateLocale) }) : undefined,
      });
      invalidateApiCache("/subscriptions");
      invalidateApiCache("/commitments");
      // Saved with the subscription now: closing must not remove it.
      setAttachments([]);
      onOpenChange(false);
      onSaved?.(saved.id);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const date = (label: string, value: string, set: (v: string) => void, hint?: string, required = false) => (
    <Field label={label} htmlFor={`${id}-${label}`} hint={hint}>
      <Input id={`${id}-${label}`} type="date" value={value} required={required} onChange={(e) => set(e.target.value)} />
    </Field>
  );

  const f = (key: string) => t(`subscriptionsUi.form.${key}` as MessageKey);

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogPopup className="w-full max-w-lg">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{subscription ? t("subscriptionsUi.form.editTitle", { name: subscription.name }) : f("addTitle")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            {!editing && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((q) => (
                  <Button key={q} type="button" size="xs" variant={provider === q ? "default" : "outline"} onClick={() => setProvider(q)}>
                    {q}
                  </Button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label={f("provider")} htmlFor={`${id}-provider`}>
                <Input id={`${id}-provider`} required value={provider} onChange={(e) => setProvider(e.target.value)} placeholder={f("providerPlaceholder")} />
              </Field>
              <Field label={f("plan")} htmlFor={`${id}-plan`}>
                <Input id={`${id}-plan`} value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder={f("planPlaceholder")} />
              </Field>
            </div>
            <Field label={f("displayName")} htmlFor={`${id}-name`} hint={f("displayNameHint")}>
              <Input
                id={`${id}-name`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${provider}${planName ? ` ${planName}` : ""}` || f("optional")}
              />
            </Field>

            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
              <Field label={f("amount")} htmlFor={`${id}-amount`}>
                <Input
                  id={`${id}-amount`}
                  inputMode="decimal"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="tabular-nums"
                />
              </Field>
              <Field label={f("currency")} htmlFor={`${id}-currency`}>
                <OptionSelect
                  id={`${id}-currency`}
                  value={currency}
                  onChange={setCurrency}
                  options={[...new Set([currency, ...COMMON_CURRENCIES])].map((code) => ({ value: code, label: code }))}
                  placeholder={f("currency")}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={f("cycle")} htmlFor={`${id}-cycle`}>
                <OptionSelect
                  id={`${id}-cycle`}
                  value={billingCycle}
                  onChange={(v) => setBillingCycle(v as BillingCycle)}
                  options={BILLING_CYCLES.map((cycle) => ({ value: cycle, label: f(`billing.${cycle}`) }))}
                  placeholder={f("cycle")}
                />
              </Field>
              {billingCycle === "custom" ? (
                <div className="grid grid-cols-[4rem_minmax(0,1fr)] gap-2">
                  <Field label={f("every")} htmlFor={`${id}-count`}>
                    <Input id={`${id}-count`} inputMode="numeric" value={intervalCount} onChange={(e) => setIntervalCount(e.target.value.replace(/\D/g, ""))} />
                  </Field>
                  <Field label={f("unitLabel")} htmlFor={`${id}-unit`}>
                    <OptionSelect
                      id={`${id}-unit`}
                      value={intervalUnit}
                      onChange={(v) => setIntervalUnit(v as IntervalUnit)}
                      options={INTERVAL_UNITS.map((unit) => ({ value: unit, label: f(`unit.${unit}`) }))}
                      placeholder={f("unitLabel")}
                    />
                  </Field>
                </div>
              ) : (
                <div />
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {date(f("purchaseDate"), purchaseDate, setPurchaseDate)}
              {date(f("startDate"), startDate, setStartDate, undefined, true)}
              {date(f("trialEnds"), trialEndsOn, setTrialEndsOn, f("trialHint"))}
              <Field label={f("nextRenewal")} htmlFor={`${id}-renewal`} hint={f("nextRenewalHint")}>
                <Input
                  id={`${id}-renewal`}
                  type="date"
                  required={!editing}
                  value={nextRenewalDate}
                  onChange={(e) => {
                    setNextRenewalDate(e.target.value);
                    setRenewalTouched(true);
                  }}
                />
              </Field>
              {date(f("expiryDate"), expiryDate, setExpiryDate, f("expiryHint"))}
              {date(f("cancellationDeadline"), cancellationDeadline, setCancellationDeadline, f("cancellationHint"))}
            </div>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
              <span>
                {f("autoRenew")}
                <span className="block text-xs text-muted-foreground">{autoRenew ? f("autoOn") : f("autoOff")}</span>
              </span>
              <Switch checked={autoRenew} onCheckedChange={setAutoRenew} />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <Field label={f("paidFrom")} htmlFor={`${id}-account`}>
                <OptionSelect
                  id={`${id}-account`}
                  value={accountId ?? NONE}
                  onChange={(v) => setAccountId(fromOption(v))}
                  options={accountOptions(accounts, t("subscriptionsUi.form.noAccount"))}
                  placeholder={f("account")}
                />
              </Field>
              <Field label={f("category")} htmlFor={`${id}-category`}>
                <OptionSelect
                  id={`${id}-category`}
                  value={categoryId ?? NONE}
                  onChange={(v) => setCategoryId(fromOption(v))}
                  options={categoryOptions(categories, "expense", t("subscriptionsUi.form.noCategory"))}
                  placeholder={f("category")}
                />
              </Field>
              {isBusiness && (
                <Field label={f("project")} htmlFor={`${id}-project`}>
                  <OptionSelect
                    id={`${id}-project`}
                    value={projectId ?? NONE}
                    onChange={(v) => setProjectId(fromOption(v))}
                    options={projectOptions(projects, t("subscriptionsUi.form.noProject"))}
                    placeholder={f("project")}
                  />
                </Field>
              )}
            </div>

            <ReminderOffsetsField value={reminderOffsets} onChange={setReminderOffsets} defaults={workspace.settings.reminderOffsets} />

            {!editing && (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    {f("recordPurchase")}
                    <span className="block text-xs text-muted-foreground">{f("recordPurchaseHint")}</span>
                  </span>
                  <Switch checked={recordPurchase} onCheckedChange={setRecordPurchase} />
                </label>
                {recordPurchase && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={f("paidFrom")} htmlFor={`${id}-paccount`}>
                      <OptionSelect
                        id={`${id}-paccount`}
                        value={purchaseAccountId ?? accountId ?? NONE}
                        onChange={(v) => setPurchaseAccountId(fromOption(v))}
                        options={accountOptions(accounts, f("chooseAccount"))}
                        placeholder={f("account")}
                      />
                    </Field>
                    <Field
                      label={f("amountPaid")}
                      htmlFor={`${id}-pamount`}
                      hint={t("subscriptionsUi.form.amountPaidHint", {
                        date: purchaseDate || startDate ? formatDay(purchaseDate || startDate, "medium", dateLocale) : f("purchaseDateFallback"),
                      })}
                    >
                      <Input
                        id={`${id}-pamount`}
                        inputMode="decimal"
                        value={purchaseAmount}
                        onChange={(e) => setPurchaseAmount(e.target.value)}
                        placeholder={amount || f("sameAsRenewal")}
                      />
                    </Field>
                  </div>
                )}
              </div>
            )}

            <Field label={f("notes")} htmlFor={`${id}-notes`}>
              <Textarea
                id={`${id}-notes`}
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={f("notesPlaceholder")}
              />
            </Field>
            <AttachmentField
              value={attachments}
              onChange={changeAttachments}
              max={1}
              label={f("invoice")}
              disabled={savedFileLoading}
              hint={recordPurchase ? f("invoiceHintRecorded") : f("invoiceHint")}
            />
            <FormError message={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {f("cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {subscription ? f("save") : f("add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
