"use client";

import { COMMON_CURRENCIES, GOAL_KINDS, type GoalKind, minorToInput, parseMoneyInput, today } from "@financeos/core";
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
import type { GoalStatus, GoalView, Priority } from "@/lib/api/types/planning";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { invalidateApiCache, useApi } from "@/lib/use-api";
import { useLocale } from "@/lib/locale-context";
import { accountOptions, Field, FormError, fromOption, NONE, OptionSelect, useCatalog } from "./shared";

export const GOAL_KIND_LABELS: Record<GoalKind, string> = {
  savings: "Savings",
  emergency_fund: "Emergency fund",
  asset_purchase: "Asset purchase",
  business_capital: "Business capital",
  travel: "Travel",
  investment: "Investment",
  education: "Education",
  dream_asset: "Dream asset",
  custom: "Other",
};

export const PRIORITY_LABELS: Record<Priority, string> = { high: "High", medium: "Medium", low: "Low" };
const STATUS_LABELS: Record<GoalStatus, string> = { active: "Active", paused: "Paused", achieved: "Achieved", archived: "Archived" };
export const GOAL_KIND_MESSAGE_KEYS: Record<GoalKind, MessageKey> = {
  savings: "planning.goalForm.savings", emergency_fund: "planning.goalForm.emergencyFund", asset_purchase: "planning.goalForm.assetPurchase",
  business_capital: "planning.goalForm.businessCapital", travel: "planning.goalForm.travel", investment: "planning.goalForm.investment",
  education: "planning.goalForm.education", dream_asset: "planning.goalForm.dreamAsset", custom: "planning.goalForm.other",
};
const PRIORITY_MESSAGE_KEYS: Record<Priority, MessageKey> = { high: "planning.goalForm.high", medium: "planning.goalForm.medium", low: "planning.goalForm.low" };
const STATUS_MESSAGE_KEYS: Record<GoalStatus, MessageKey> = { active: "planning.goalForm.active", paused: "planning.goalForm.paused", achieved: "planning.goalForm.achieved", archived: "planning.goalForm.archived" };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal?: GoalView | null;
  defaultKind?: GoalKind;
  onSaved?: (id: string) => void;
};

/** Goals, dream assets (a price to reach) and savings plans (a monthly amount). */
export function GoalFormDialog({ open, onOpenChange, goal, defaultKind = "savings", onSaved }: Props) {
  const id = useId();
  const { t } = useLocale();
  const router = useRouter();
  const { workspace, isBusiness } = useApp();
  const { accounts } = useCatalog({ projects: isBusiness });
  const [kind, setKind] = useState<GoalKind>(defaultKind);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [targetDate, setTargetDate] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [monthlyPlan, setMonthlyPlan] = useState("");
  const [starting, setStarting] = useState("");
  const [linkedAccountId, setLinkedAccountId] = useState<string | null>(null);
  const [status, setStatus] = useState<GoalStatus>("active");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [picture, setPicture] = useState<Attachment[]>([]);
  const [pictureTouched, setPictureTouched] = useState(false);
  const savedPicture = useApi<Attachment>(open && goal?.imageFileId ? `/files/${goal.imageFileId}/info` : null);

  useEffect(() => {
    if (!open) return;
    const g = goal;
    setPicture([]);
    setPictureTouched(false);
    setError(null);
    setKind(g?.kind ?? defaultKind);
    setName(g?.name ?? "");
    setTarget(g ? minorToInput(g.targetAmount, g.currency) : "");
    setCurrency(g?.currency ?? workspace.baseCurrency);
    setTargetDate(g?.targetDate ?? "");
    setPriority(g?.priority ?? "medium");
    setMonthlyPlan(g?.monthlyPlan ? minorToInput(g.monthlyPlan, g.currency) : "");
    setStarting(g?.startingAmount ? minorToInput(g.startingAmount, g.currency) : "");
    setLinkedAccountId(g?.linkedAccountId ?? null);
    setStatus(g?.status ?? "active");
    setNotes(g?.notes ?? "");
  }, [open, goal, defaultKind, workspace.baseCurrency]);

  useEffect(() => {
    if (open && !pictureTouched && savedPicture.data) setPicture([savedPicture.data]);
  }, [open, pictureTouched, savedPicture.data]);

  const close = (next: boolean) => {
    if (!next) discardNewAttachments(picture);
    onOpenChange(next);
  };

  const dream = kind === "dream_asset";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const targetAmount = parseMoneyInput(target, currency);
    if (!targetAmount) return setError(dream ? t("planning.goalForm.priceRequired") : t("planning.goalForm.targetRequired"));
    // An edit waits until the saved picture has loaded.
    const pictureKnown = !goal?.imageFileId || pictureTouched || Boolean(savedPicture.data || savedPicture.error);
    if (pictureKnown && !picture.length) return setError(t("planning.goalForm.pictureRequired"));
    const plan = monthlyPlan ? parseMoneyInput(monthlyPlan, currency) : null;
    if (monthlyPlan && plan === null) return setError(t("planning.goalForm.monthlyAmountInvalid"));
    const start = starting ? parseMoneyInput(starting, currency) : 0;
    if (start === null) return setError(t("planning.goalForm.startingInvalid"));
    const body = {
      kind,
      name: name.trim() || GOAL_KIND_LABELS[kind],
      targetAmount,
      currency,
      targetDate: targetDate || null,
      priority,
      monthlyPlan: plan,
      startingAmount: start,
      linkedAccountId,
      notes: notes.trim() || null,
      ...(!goal || pictureTouched ? { imageFileId: picture[0]?.id ?? null } : {}),
      ...(goal ? { status } : {}),
    };
    setSaving(true);
    try {
      const saved = goal
        ? await clientApi<GoalView>(`/goals/${goal.id}`, { method: "PATCH", body })
        : await clientApi<GoalView>("/goals", { method: "POST", body });
      toast.success(goal ? t("planning.goalForm.updated") : t("planning.goalForm.added", { name: saved.name }));
      if (!goal && saved.status === "achieved") toast.success(t("planning.goalForm.alreadyReached"));
      invalidateApiCache("/goals");
      setPicture([]);
      onOpenChange(false);
      onSaved?.(saved.id);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{goal ? t("planning.goalForm.edit", { name: goal.name }) : dream ? t("planning.goalForm.addDream") : t("planning.goalForm.setGoal")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {GOAL_KINDS.map((k) => (
                <Button key={k} type="button" size="xs" variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)}>
                  {t(GOAL_KIND_MESSAGE_KEYS[k])}
                </Button>
              ))}
            </div>
            <Field label={dream ? t("planning.goalForm.what") : t("planning.goalForm.name")} htmlFor={`${id}-name`}>
              <Input
                id={`${id}-name`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={dream ? t("planning.goalForm.dreamPlaceholder") : t("planning.goalForm.goalPlaceholder")}
              />
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
              <Field label={dream ? t("planning.goalForm.price") : t("planning.goalForm.targetAmount")} htmlFor={`${id}-target`}>
                <Input id={`${id}-target`} inputMode="decimal" required value={target} onChange={(e) => setTarget(e.target.value)} className="tabular-nums" />
              </Field>
              <Field label={t("planning.goalForm.currency")} htmlFor={`${id}-currency`}>
                <OptionSelect
                  id={`${id}-currency`}
                  value={currency}
                  onChange={setCurrency}
                  options={[...new Set([currency, ...COMMON_CURRENCIES])].map((code) => ({ value: code, label: code }))}
                  placeholder={t("planning.goalForm.currency")}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("planning.goalForm.targetDate")} htmlFor={`${id}-date`} hint={t("planning.goalForm.optional")}>
                <Input id={`${id}-date`} type="date" min={today(workspace.timezone)} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
              </Field>
              <Field label={t("planning.goalForm.priority")} htmlFor={`${id}-priority`}>
                <OptionSelect
                  id={`${id}-priority`}
                  value={priority}
                  onChange={(v) => setPriority(v as Priority)}
                  options={(["high", "medium", "low"] as const).map((value) => ({ value, label: t(PRIORITY_MESSAGE_KEYS[value]) }))}
                  placeholder={t("planning.goalForm.priority")}
                />
              </Field>
              <Field label={t("planning.goalForm.savingEachMonth")} htmlFor={`${id}-plan`} hint={t("planning.goalForm.savingsPlanHint")}>
                <Input
                  id={`${id}-plan`}
                  inputMode="decimal"
                  value={monthlyPlan}
                  onChange={(e) => setMonthlyPlan(e.target.value)}
                  placeholder={t("planning.goalForm.optional")}
                  className="tabular-nums"
                />
              </Field>
              <Field label={t("planning.goalForm.alreadySaved")} htmlFor={`${id}-starting`}>
                <Input
                  id={`${id}-starting`}
                  inputMode="decimal"
                  value={starting}
                  onChange={(e) => setStarting(e.target.value)}
                  placeholder="0"
                  className="tabular-nums"
                  disabled={Boolean(linkedAccountId)}
                />
              </Field>
            </div>
            <Field
              label={t("planning.goalForm.accountBalance")}
              htmlFor={`${id}-account`}
              hint={t("planning.goalForm.accountBalanceHint")}
            >
              <OptionSelect
                id={`${id}-account`}
                value={linkedAccountId ?? NONE}
                onChange={(v) => setLinkedAccountId(fromOption(v))}
                options={accountOptions(accounts, t("planning.goalForm.noAccountLog"))}
                placeholder={t("planning.goalForm.noAccount")}
              />
            </Field>
            {goal && (
              <Field label={t("planning.goalForm.status")} htmlFor={`${id}-status`}>
                <OptionSelect
                  id={`${id}-status`}
                  value={status}
                  onChange={(v) => setStatus(v as GoalStatus)}
                  options={(["active", "paused", "achieved", "archived"] as const).map((value) => ({ value, label: t(STATUS_MESSAGE_KEYS[value]) }))}
                  placeholder={t("planning.goalForm.status")}
                />
              </Field>
            )}
            <Field label={t("planning.goalForm.notes")} htmlFor={`${id}-notes`}>
              <Textarea
                id={`${id}-notes`}
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={dream ? t("planning.goalForm.dreamNotesPlaceholder") : t("planning.goalForm.optional")}
              />
            </Field>
            <AttachmentField
              value={picture}
              onChange={(next) => {
                setPicture(next);
                setPictureTouched(true);
              }}
              max={1}
              kind="other"
              imagesOnly
              label={t("planning.goalForm.picture")}
              hint={dream ? t("planning.goalForm.dreamPhotoHint") : null}
              disabled={Boolean(goal?.imageFileId && !savedPicture.data && !savedPicture.error && !pictureTouched)}
            />
            <FormError message={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {t("planning.goalForm.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {goal ? t("planning.goalForm.save") : dream ? t("planning.goalForm.addDream") : t("planning.goalForm.addGoal")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

/** Add money to a goal or take some out, optionally moving it between accounts. */
export function ContributionDialog({ goal, mode, onClose }: { goal: GoalView | null; mode: "add" | "withdraw"; onClose: () => void }) {
  const id = useId();
  const { t } = useLocale();
  const router = useRouter();
  const { money, workspace, isBusiness } = useApp();
  const { accounts } = useCatalog({ projects: isBusiness });
  const [kind, setKind] = useState<"add" | "withdraw">(mode);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today(workspace.timezone));
  const [note, setNote] = useState("");
  const [transfer, setTransfer] = useState(false);
  const [fromAccountId, setFromAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!goal) return;
    setKind(mode);
    setAmount(goal.monthlyPlan && mode === "add" ? minorToInput(goal.monthlyPlan, goal.currency) : "");
    setDate(today(workspace.timezone));
    setNote("");
    setError(null);
    setTransfer(Boolean(goal.linkedAccountId));
    setFromAccountId(mode === "withdraw" ? goal.linkedAccountId : null);
    setToAccountId(mode === "add" ? goal.linkedAccountId : null);
  }, [goal, mode, workspace.timezone]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!goal) return;
    setError(null);
    const minor = parseMoneyInput(amount, goal.currency);
    if (!minor) return setError(t("planning.goalForm.enterAmount"));
    if (transfer && (!fromAccountId || !toAccountId)) return setError(t("planning.goalForm.chooseBothAccounts"));
    setSaving(true);
    try {
      const result = await clientApi<{ achieved: boolean }>(`/goals/${goal.id}/contributions`, {
        method: "POST",
        body: {
          amount: kind === "add" ? minor : -minor,
          date,
          note: note.trim() || null,
          transfer: transfer ? { fromAccountId, toAccountId } : null,
        },
      });
      toast.success(kind === "add" ? t("planning.goalForm.addedTo", { amount: money(minor, goal.currency), name: goal.name }) : t("planning.goalForm.takenFrom", { amount: money(minor, goal.currency), name: goal.name }));
      if (result.achieved) toast.success(t("planning.goalForm.reached", { name: goal.name }));
      invalidateApiCache("/goals");
      onClose();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const options = accountOptions(accounts, t("planning.shared.chooseAccount"));
  return (
    <Dialog open={goal !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{goal ? (kind === "add" ? t("planning.goalForm.addTo", { name: goal.name }) : t("planning.goalForm.withdrawFrom", { name: goal.name })) : t("planning.goalForm.contribution")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            <div className="flex items-center gap-1 rounded-lg bg-muted/50 p-1" role="radiogroup" aria-label={t("planning.commitmentForm.direction")}>
              {(["add", "withdraw"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  onClick={() => setKind(value)}
                  className={cn(
                    "flex-1 rounded-md px-2.5 py-1 text-xs transition-colors",
                    kind === value ? "bg-background font-medium shadow-xs" : "text-muted-foreground",
                  )}
                >
                  {value === "add" ? t("planning.goalForm.addMoney") : t("planning.goalForm.withdraw")}
                </button>
              ))}
            </div>
            {goal && (
              <p className="text-sm text-muted-foreground">
                {t("planning.goalForm.savedOf", { current: money(goal.current, goal.currency), target: money(goal.targetAmount, goal.currency) })}
                {goal.currentSource === "account" && goal.linkedAccountName ? t("planning.goalForm.accountBalanceNote", { account: goal.linkedAccountName }) : ""}.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label={`${t("planning.goalForm.amount")} (${goal?.currency ?? ""})`} htmlFor={`${id}-amount`}>
                <Input id={`${id}-amount`} inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular-nums" />
              </Field>
              <Field label={t("planning.goalForm.date")} htmlFor={`${id}-date`}>
                <Input id={`${id}-date`} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
            </div>
            <div className="space-y-3 rounded-lg border border-border p-3">
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  {t("planning.goalForm.transferToggle")}
                  <span className="block text-xs text-muted-foreground">{t("planning.goalForm.transferHelp")}</span>
                </span>
                <Switch checked={transfer} onCheckedChange={setTransfer} />
              </label>
              {transfer && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("planning.goalForm.from")} htmlFor={`${id}-from`}>
                    <OptionSelect
                      id={`${id}-from`}
                      value={fromAccountId ?? NONE}
                      onChange={(v) => setFromAccountId(fromOption(v))}
                      options={options}
                      placeholder={t("planning.goalForm.account")}
                    />
                  </Field>
                  <Field label={t("planning.goalForm.to")} htmlFor={`${id}-to`}>
                    <OptionSelect
                      id={`${id}-to`}
                      value={toAccountId ?? NONE}
                      onChange={(v) => setToAccountId(fromOption(v))}
                      options={options}
                      placeholder={t("planning.goalForm.account")}
                    />
                  </Field>
                </div>
              )}
            </div>
            <Field label={t("planning.goalForm.note")} htmlFor={`${id}-note`}>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("planning.goalForm.optional")} />
            </Field>
            <FormError message={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {t("planning.goalForm.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {kind === "add" ? t("planning.goalForm.addMoney") : t("planning.goalForm.withdraw")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
