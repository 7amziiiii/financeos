"use client";

import { formatDay, minorToInput, today } from "@financeos/core";
import { ArrowDownLeft, ArrowUpRight, ChartLine, CircleAlert, Coins, Pencil, Percent, Plus, Trash2, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, Suspense, useCallback, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { type Attachment, AttachmentField, discardNewAttachments } from "@/components/app/attachment-field";
import { EmptyNote, EmptyState, Facts, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Investment, InvestmentDetail, InvestmentKind, InvestmentList } from "@/lib/api/types/wealth";
import { cn } from "@/lib/cn";
import { percentText } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import {
  AccountSelect,
  ConfirmDialog,
  CurrencySelect,
  Field,
  FormError,
  KindSelect,
  LinkedTransactions,
  MoneyInput,
  NewParamOpener,
  ParamTabs,
  toMinor,
  useRefresh,
  useWealthKindLabels,
} from "./shared";
import { ValuationDialog, ValuationHistory } from "./valuations";

function GainText({ value, currency, className }: { value: number | null; currency?: string; className?: string }) {
  const { money } = useApp();
  if (value === null) return <span className={cn("text-muted-foreground", className)}>—</span>;
  return (
    <span className={cn("tabular-nums", value > 0 ? "text-money-in" : value < 0 && "text-red-600 dark:text-red-400", className)}>
      {money(value, currency, { signed: true })}
    </span>
  );
}

// ------------------------------------------------------------------- list

export function InvestmentsView({ list, status }: { list: InvestmentList; status: string }) {
  const { t, locale } = useLocale();
  const kinds = useWealthKindLabels().investments;
  const { money, canWrite } = useApp();
  const [creating, setCreating] = useState(false);
  const [flow, setFlow] = useState<{
    investment: Investment;
    direction: "out" | "in";
  } | null>(null);
  const [valuing, setValuing] = useState<Investment | null>(null);
  const openCreate = useCallback(() => setCreating(true), []);
  const { totals } = list;

  const dialogs = (
    <>
      <Suspense>
        <NewParamOpener onNew={openCreate} />
      </Suspense>
      <InvestmentFormDialog open={creating} onOpenChange={setCreating} />
      {flow && <FlowDialog open onOpenChange={(open) => !open && setFlow(null)} investment={flow.investment} direction={flow.direction} />}
      {valuing && (
        <ValuationDialog
          open
          onOpenChange={(open) => !open && setValuing(null)}
          endpoint={`/investments/${valuing.id}`}
          name={valuing.name}
          currency={valuing.currency}
          currentValue={valuing.value}
        />
      )}
    </>
  );

  const tabs = (
    <ParamTabs
      param="status"
      label={t("holdingsUi.investments.status")}
      value={status}
      options={[
        { value: "active", label: t("holdingsUi.investments.tabActive") },
        { value: "closed", label: t("holdingsUi.investments.tabClosed") },
        { value: "all", label: t("holdingsUi.investments.tabAll") },
      ]}
    />
  );

  if (list.items.length === 0 && status === "active") {
    return (
      <>
        {tabs}
        <EmptyState
          icon={ChartLine}
          title={t("holdingsUi.investments.emptyTitle")}
          description={t("holdingsUi.investments.emptyDescription")}
          action={
            canWrite ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-3.5" /> {t("holdingsUi.investments.add")}
              </Button>
            ) : undefined
          }
        />
        {dialogs}
      </>
    );
  }

  // Not `count - valuedCount`: that also counts valued holdings without an exchange rate.
  const unvalued = list.items.filter((item) => item.valueSource === "cost_basis").length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Wallet}
          label={t("holdingsUi.investments.portfolioValue")}
          value={money(totals.value)}
          hint={unvalued ? t("holdingsUi.investments.countedAtCost", { count: unvalued }) : t("holdingsUi.investments.holdingsCount", { count: totals.count })}
          tone={unvalued ? "warn" : "good"}
          href="/wealth/net-worth"
        />
        <StatCard
          icon={Coins}
          label={t("holdingsUi.investments.putIn")}
          value={money(totals.contributed)}
          hint={t("holdingsUi.investments.takenOut", { amount: money(totals.withdrawn) })}
        />
        <StatCard
          icon={TrendingUp}
          label={t("holdingsUi.investments.gains")}
          value={<GainText value={totals.unrealizedGain + totals.realizedGain} />}
          hint={t("holdingsUi.investments.realised", { amount: money(totals.realizedGain, undefined, { signed: true }) })}
        />
        <StatCard
          icon={Percent}
          label={t("holdingsUi.investments.roi")}
          value={totals.roi === null ? "—" : percentText(totals.roi)}
          hint={totals.valuedCount ? t("holdingsUi.investments.roiValued", { count: totals.valuedCount }) : t("holdingsUi.investments.roiNone")}
        />
      </div>

      {list.byKind.length > 0 && (
        <Section title={t("holdingsUi.investments.byKind")} hint={t("holdingsUi.investments.byKindHint")}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="[&>th]:px-2 [&>th]:py-1.5 [&>th]:text-start [&>th]:font-medium">
                  <th>{t("holdingsUi.investments.colKind")}</th>
                  <th className="text-end!">{t("holdingsUi.investments.colValue")}</th>
                  <th className="hidden text-end! sm:table-cell">{t("holdingsUi.investments.colCostBasis")}</th>
                  <th className="hidden text-end! md:table-cell">{t("holdingsUi.investments.colUnrealised")}</th>
                  <th className="hidden text-end! md:table-cell">{t("holdingsUi.investments.colRealised")}</th>
                  <th className="text-end!">{t("holdingsUi.investments.colRoi")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.byKind.map((k) => (
                  <tr key={k.kind} className="[&>td]:px-2 [&>td]:py-1.5">
                    <td>
                      {kinds[k.kind]} <span className="text-xs text-muted-foreground">· {k.count}</span>
                    </td>
                    <td className="text-end tabular-nums">{money(k.value)}</td>
                    <td className="hidden text-end tabular-nums sm:table-cell">{money(k.costBasis)}</td>
                    <td className="hidden text-end md:table-cell">
                      <GainText value={k.valuedCount ? k.unrealizedGain : null} />
                    </td>
                    <td className="hidden text-end md:table-cell">
                      <GainText value={k.realizedGain} />
                    </td>
                    <td className="text-end tabular-nums">{percentText(k.roi)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {tabs}

      {list.unconvertible.length > 0 && (
        <Link
          href="/settings/currency"
          className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
        >
          <CircleAlert className="size-3.5 shrink-0" />
          {t("holdingsUi.investments.unconverted", {
            names: list.unconvertible.map((u) => `${u.name} (${u.currency})`).join(locale === "ar-PS" ? "، " : ", "),
          })}
        </Link>
      )}

      {list.items.length === 0 ? (
        <EmptyState
          icon={ChartLine}
          title={t(status === "closed" ? "holdingsUi.investments.closedEmptyTitle" : "holdingsUi.investments.emptyTitle")}
          description={t(status === "closed" ? "holdingsUi.investments.closedEmptyDescription" : "holdingsUi.investments.emptyDescription")}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{t("holdingsUi.investments.colInvestment")}</th>
                <th className="text-end!">{t("holdingsUi.investments.colValue")}</th>
                <th className="hidden text-end! md:table-cell">{t("holdingsUi.investments.colCostBasis")}</th>
                <th className="hidden text-end! sm:table-cell">{t("holdingsUi.investments.colGain")}</th>
                <th className="hidden text-end! md:table-cell">{t("holdingsUi.investments.colRoi")}</th>
                {canWrite && <th className="hidden w-52 lg:table-cell" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.items.map((inv) => (
                <tr key={inv.id} className="[&>td]:px-3 [&>td]:py-2.5">
                  <td className="min-w-0">
                    <Link href={`/wealth/investments/${inv.id}`} className="flex items-center gap-2 hover:underline underline-offset-4">
                      <span dir="auto" className="truncate font-medium">
                        {inv.name}
                      </span>
                      {inv.status === "closed" && <StatusBadge status="cancelled" label={t("holdingsUi.investments.closedBadge")} />}
                    </Link>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[kinds[inv.kind], inv.institution, inv.currency].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="text-end">
                    <span className="block tabular-nums">{money(inv.value, inv.currency)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {inv.valueSource === "cost_basis" ? (
                        <Badge variant="warning" size="sm">
                          {t("holdingsUi.investments.atCost")}
                        </Badge>
                      ) : inv.valuationOutdated ? (
                        t("holdingsUi.investments.movedSinceValue")
                      ) : inv.valuedAt ? (
                        t("holdingsUi.investments.valuedOn", { date: formatDay(inv.valuedAt, "short", locale === "en" ? undefined : locale) })
                      ) : null}
                    </span>
                  </td>
                  <td className="hidden text-end tabular-nums md:table-cell">{money(inv.metrics.costBasis, inv.currency)}</td>
                  <td className="hidden text-end sm:table-cell">
                    <GainText value={inv.metrics.unrealizedGain} currency={inv.currency} className="block" />
                    {inv.metrics.realizedGain !== 0 && (
                      <span className="block text-xs text-muted-foreground">
                        {t("holdingsUi.investments.realised", {
                          amount: money(inv.metrics.realizedGain, inv.currency, {
                            signed: true,
                          }),
                        })}
                      </span>
                    )}
                  </td>
                  <td className="hidden text-end tabular-nums md:table-cell">{percentText(inv.metrics.roi)}</td>
                  {canWrite && (
                    <td className="hidden text-end lg:table-cell">
                      {inv.status === "active" && (
                        <span className="inline-flex gap-1">
                          <Button size="xs" variant="outline" onClick={() => setFlow({ investment: inv, direction: "out" })}>
                            {t("holdingsUi.investments.addMoney")}
                          </Button>
                          <Button size="xs" variant="ghost" onClick={() => setFlow({ investment: inv, direction: "in" })}>
                            {t("holdingsUi.investments.withdraw")}
                          </Button>
                          <Button size="xs" variant="ghost" onClick={() => setValuing(inv)}>
                            {t("holdingsUi.investments.value")}
                          </Button>
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialogs}
    </div>
  );
}

export function AddInvestmentButton() {
  const { t } = useLocale();
  const { canWrite } = useApp();
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <>
      <Button size="xs" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t("holdingsUi.investments.add")}
      </Button>
      <InvestmentFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

// ------------------------------------------------------------------- forms

export function InvestmentFormDialog({
  open,
  onOpenChange,
  investment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  investment?: Investment | null;
}) {
  const { t } = useLocale();
  const kinds = useWealthKindLabels().investments;
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const { workspace } = useApp();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<InvestmentKind>("savings_certificate");
  const [institution, setInstitution] = useState("");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [openedOn, setOpenedOn] = useState("");
  const [maturityDate, setMaturityDate] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [openingCost, setOpeningCost] = useState("");
  const [currentValue, setCurrentValue] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setName(investment?.name ?? "");
    setKind(investment?.kind ?? "savings_certificate");
    setInstitution(investment?.institution ?? "");
    setCurrency(investment?.currency ?? workspace.baseCurrency);
    setOpenedOn(investment?.openedOn ?? "");
    setMaturityDate(investment?.maturityDate ?? "");
    setInterestRate(investment?.interestRate ? String(Number(investment.interestRate)) : "");
    setOpeningCost(investment?.openingCostBasis ? minorToInput(investment.openingCostBasis, investment.currency) : "");
    setCurrentValue("");
    setNotes(investment?.notes ?? "");
  }, [open, investment, workspace.baseCurrency]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const opening = openingCost ? toMinor(openingCost, currency) : 0;
    if (opening === null) return setError(t("holdingsUi.investments.openingError"));
    const value = currentValue ? toMinor(currentValue, currency) : null;
    if (currentValue && value === null) return setError(t("holdingsUi.investments.valueError"));
    if (interestRate && !/^\d+(\.\d+)?$/.test(interestRate.trim())) return setError(t("holdingsUi.investments.rateError"));
    const body = {
      name: name.trim(),
      kind,
      institution: institution.trim() || null,
      currency,
      openedOn: openedOn || null,
      maturityDate: maturityDate || null,
      interestRate: interestRate.trim() || null,
      openingCostBasis: opening,
      notes: notes.trim() || null,
    };
    setSaving(true);
    try {
      if (investment) {
        await clientApi(`/investments/${investment.id}`, {
          method: "PATCH",
          body,
        });
        toast.success(t("holdingsUi.investments.updated"));
        refresh();
      } else {
        const created = await clientApi<InvestmentDetail>("/investments", {
          method: "POST",
          body: { ...body, currentValue: value },
        });
        toast.success(t("holdingsUi.investments.added"), {
          description: t("holdingsUi.investments.addedDescription"),
        });
        refresh();
        router.push(`/wealth/investments/${created.id}`);
      }
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{investment ? t("holdingsUi.investments.editName", { name: investment.name }) : t("holdingsUi.investments.add")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <Field label={t("holdingsUi.investments.name")} htmlFor={`${id}-name`}>
              <Input
                id={`${id}-name`}
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("holdingsUi.investments.namePlaceholder")}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("holdingsUi.investments.kind")} htmlFor={`${id}-kind`}>
                <KindSelect id={`${id}-kind`} value={kind} onChange={setKind} labels={kinds} />
              </Field>
              <Field label={t("holdingsUi.investments.currency")} htmlFor={`${id}-currency`}>
                <CurrencySelect id={`${id}-currency`} value={currency} onChange={setCurrency} />
              </Field>
            </div>
            <Field label={t("holdingsUi.investments.institution")} htmlFor={`${id}-institution`}>
              <Input
                id={`${id}-institution`}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder={t("holdingsUi.investments.institutionPlaceholder")}
              />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label={t("holdingsUi.investments.opened")} htmlFor={`${id}-opened`}>
                <Input id={`${id}-opened`} type="date" value={openedOn} onChange={(e) => setOpenedOn(e.target.value)} />
              </Field>
              <Field label={t("holdingsUi.investments.matures")} htmlFor={`${id}-maturity`}>
                <Input id={`${id}-maturity`} type="date" value={maturityDate} onChange={(e) => setMaturityDate(e.target.value)} />
              </Field>
              <Field label={t("holdingsUi.investments.rate")} htmlFor={`${id}-rate`}>
                <Input
                  id={`${id}-rate`}
                  inputMode="decimal"
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                  placeholder="11.28"
                  dir="ltr"
                />
              </Field>
            </div>
            <Field label={t("holdingsUi.investments.openingCost")} htmlFor={`${id}-opening`} hint={t("holdingsUi.investments.openingHint")}>
              <MoneyInput id={`${id}-opening`} value={openingCost} onChange={setOpeningCost} currency={currency} placeholder="0" />
            </Field>
            {!investment && (
              <Field label={t("holdingsUi.investments.worthNow")} htmlFor={`${id}-value`} hint={t("holdingsUi.investments.worthNowHint")}>
                <MoneyInput
                  id={`${id}-value`}
                  value={currentValue}
                  onChange={setCurrentValue}
                  currency={currency}
                  placeholder={t("holdingsUi.investments.optional")}
                />
              </Field>
            )}
            <Field label={t("holdingsUi.investments.notes")} htmlFor={`${id}-notes`}>
              <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("holdingsUi.investments.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {investment ? t("holdingsUi.investments.save") : t("holdingsUi.investments.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

/** Money into the holding (contribution) or back out (withdrawal / sale). */
export function FlowDialog({
  open,
  onOpenChange,
  investment,
  direction: initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  investment: Investment;
  direction: "out" | "in";
}) {
  const { t } = useLocale();
  const id = useId();
  const refresh = useRefresh();
  const { workspace, money } = useApp();
  const [direction, setDirection] = useState(initial);
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(today(workspace.timezone));
  const [costBasis, setCostBasis] = useState("");
  const [note, setNote] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDirection(initial);
    setAmount("");
    setAccountId(null);
    setDate(today(workspace.timezone));
    setCostBasis("");
    setNote("");
    setAttachments([]);
    setError(null);
  }, [open, initial, workspace.timezone]);

  const minor = toMinor(amount, investment.currency);
  const basis = costBasis ? toMinor(costBasis, investment.currency) : null;
  // Left empty, the money still invested comes back first; the rest is gain.
  const released = costBasis ? basis : Math.min(minor ?? 0, investment.metrics.costBasis);

  // Receipts uploaded for something that was never recorded are removed again.
  const close = (next: boolean) => {
    if (!next) discardNewAttachments(attachments);
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!minor) return setError(t("holdingsUi.investments.amountRequired"));
    if (!accountId) return setError(direction === "out" ? t("holdingsUi.investments.fromAccountError") : t("holdingsUi.investments.intoAccountError"));
    if (costBasis && basis === null) return setError(t("holdingsUi.investments.basisError"));
    if (!attachments.length) return setError(t("holdingsUi.investments.attachmentError"));
    setSaving(true);
    setError(null);
    try {
      await clientApi(`/investments/${investment.id}/flows`, {
        method: "POST",
        body: {
          direction,
          amount: minor,
          accountId,
          date,
          costBasis: direction === "in" ? basis : null,
          note: note.trim() || null,
          attachmentFileIds: attachments.length ? attachments.map((file) => file.id) : undefined,
        },
      });
      toast.success(direction === "out" ? t("holdingsUi.investments.contributionRecorded") : t("holdingsUi.investments.withdrawalRecorded"));
      refresh();
      setAttachments([]);
      onOpenChange(false);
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
            <DialogTitle>{investment.name}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <div className="flex gap-1.5">
              <Button type="button" size="xs" variant={direction === "out" ? "default" : "outline"} onClick={() => setDirection("out")}>
                <ArrowUpRight className="size-3.5" /> {t("holdingsUi.investments.addMoney")}
              </Button>
              <Button type="button" size="xs" variant={direction === "in" ? "default" : "outline"} onClick={() => setDirection("in")}>
                <ArrowDownLeft className="size-3.5" /> {t("holdingsUi.investments.withdrawSell")}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {direction === "out" ? t("holdingsUi.investments.flowOutHint") : t("holdingsUi.investments.flowInHint")}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("holdingsUi.investments.amount")} htmlFor={`${id}-amount`}>
                <MoneyInput id={`${id}-amount`} value={amount} onChange={setAmount} currency={investment.currency} required />
              </Field>
              <Field label={t("holdingsUi.investments.date")} htmlFor={`${id}-date`}>
                <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </Field>
            </div>
            <Field label={direction === "out" ? t("holdingsUi.investments.fromAccount") : t("holdingsUi.investments.intoAccount")} htmlFor={`${id}-account`}>
              <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} enabled={open} />
            </Field>
            {direction === "in" && (
              <Field
                label={t("holdingsUi.investments.costOfTaken")}
                htmlFor={`${id}-basis`}
                hint={t("holdingsUi.investments.costHint", { amount: money(investment.metrics.costBasis, investment.currency) })}
              >
                <MoneyInput
                  id={`${id}-basis`}
                  value={costBasis}
                  onChange={setCostBasis}
                  currency={investment.currency}
                  placeholder={t("holdingsUi.investments.optional")}
                />
              </Field>
            )}
            {direction === "in" && minor !== null && minor > 0 && released !== null && (costBasis || minor > released) && (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                {minor - released >= 0
                  ? t("holdingsUi.investments.realisedGainLine", { amount: money(Math.abs(minor - released), investment.currency) })
                  : t("holdingsUi.investments.realisedLossLine", { amount: money(Math.abs(minor - released), investment.currency) })}
              </p>
            )}
            <Field label={t("holdingsUi.investments.note")} htmlFor={`${id}-note`}>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <AttachmentField
              value={attachments}
              onChange={setAttachments}
              label={t("holdingsUi.investments.attachmentLabel")}
              hint={t("holdingsUi.investments.attachmentHint")}
            />
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {t("holdingsUi.investments.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {direction === "out" ? t("holdingsUi.investments.recordContribution") : t("holdingsUi.investments.recordWithdrawal")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

// ------------------------------------------------------------------ detail

export function InvestmentDetailView({ investment }: { investment: InvestmentDetail }) {
  const { t, locale } = useLocale();
  const kinds = useWealthKindLabels().investments;
  const { money, canWrite } = useApp();
  const router = useRouter();
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [flow, setFlow] = useState<"out" | "in" | null>(null);
  const [valuing, setValuing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const m = investment.metrics;
  const active = investment.status === "active";
  const linked = investment.flows.length;

  const remove = async () => {
    try {
      await clientApi(`/investments/${investment.id}`, {
        method: "DELETE",
        query: { voidLinked: linked > 0 },
      });
      toast.success(t("holdingsUi.investments.deleted"));
      refresh();
      router.push("/wealth/investments");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const setStatus = async (status: "active" | "closed") => {
    try {
      await clientApi(`/investments/${investment.id}`, {
        method: "PATCH",
        body: { status },
      });
      toast.success(status === "closed" ? t("holdingsUi.investments.closed") : t("holdingsUi.investments.reopened"));
      refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4">
          <div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              {[kinds[investment.kind], investment.institution, investment.currency].filter(Boolean).join(" · ")}
              {!active && <StatusBadge status="cancelled" label={t("holdingsUi.investments.closedBadge")} />}
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{money(investment.value, investment.currency)}</p>
            {investment.valueSource === "cost_basis" ? (
              <p className="text-xs text-amber-600 dark:text-amber-400">{t("holdingsUi.investments.noValuation")}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {investment.valuedAt
                  ? t("holdingsUi.investments.valuedDate", { date: formatDay(investment.valuedAt, undefined, locale === "en" ? undefined : locale) })
                  : "—"}
                {investment.valuationOutdated ? t("holdingsUi.investments.movedSinceThen") : ""}
              </p>
            )}
            {investment.base === null && (
              <Link href="/settings/currency" className="text-xs text-amber-600 hover:underline dark:text-amber-400">
                {t("holdingsUi.investments.noRate", { currency: investment.currency })}
              </Link>
            )}
          </div>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              {active && (
                <>
                  <Button size="sm" onClick={() => setFlow("out")}>
                    <ArrowUpRight className="size-3.5" /> {t("holdingsUi.investments.addMoney")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setFlow("in")}>
                    <ArrowDownLeft className="size-3.5" /> {t("holdingsUi.investments.withdraw")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setValuing(true)}>
                    <TrendingUp className="size-3.5" /> {t("holdingsUi.investments.updateValue")}
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> {t("holdingsUi.investments.edit")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void setStatus(active ? "closed" : "active")}>
                {active ? t("holdingsUi.investments.close") : t("holdingsUi.investments.reopen")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                <Trash2 className="size-3.5" /> {t("holdingsUi.investments.delete")}
              </Button>
            </div>
          )}
        </div>
        <Section title={t("holdingsUi.investments.valueOverTime")}>
          <ValuationHistory endpoint={`/investments/${investment.id}`} valuations={investment.valuations} currency={investment.currency} canEdit={canWrite} />
        </Section>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Coins}
          label={t("holdingsUi.investments.putIn")}
          value={money(m.contributed, investment.currency)}
          hint={
            investment.openingCostBasis
              ? t("holdingsUi.investments.inclBefore", { amount: money(investment.openingCostBasis, investment.currency) })
              : undefined
          }
        />
        <StatCard
          icon={ArrowDownLeft}
          label={t("holdingsUi.investments.takenOutLabel")}
          value={money(m.withdrawn, investment.currency)}
          hint={t("holdingsUi.investments.stillInvested", { amount: money(m.costBasis, investment.currency) })}
        />
        <StatCard
          icon={TrendingUp}
          label={t("holdingsUi.investments.unrealisedGain")}
          value={<GainText value={m.unrealizedGain} currency={investment.currency} />}
          hint={t("holdingsUi.investments.realised", { amount: money(m.realizedGain, investment.currency, { signed: true }) })}
        />
        <StatCard icon={Percent} label={t("holdingsUi.investments.roi")} value={percentText(m.roi)} hint={t("holdingsUi.investments.roiHint")} />
      </div>

      <Section title={t("holdingsUi.investments.details")}>
        <Facts
          items={[
            {
              label: t("holdingsUi.investments.opened"),
              value: investment.openedOn ? formatDay(investment.openedOn, undefined, locale === "en" ? undefined : locale) : "—",
            },
            {
              label: t("holdingsUi.investments.matures"),
              value: investment.maturityDate ? formatDay(investment.maturityDate, undefined, locale === "en" ? undefined : locale) : "—",
            },
            {
              label: t("holdingsUi.investments.interestRate"),
              value: investment.interestRate ? `${Number(investment.interestRate)}%` : "—",
            },
            {
              label: t("holdingsUi.investments.costBasis"),
              value: money(m.costBasis, investment.currency),
            },
            investment.unconvertedFlows > 0 && {
              label: t("holdingsUi.investments.notConverted"),
              value: t("holdingsUi.investments.unconvertedFlows", { count: investment.unconvertedFlows }),
            },
            investment.notes ? { label: t("holdingsUi.investments.notes"), value: investment.notes } : false,
          ]}
        />
      </Section>

      <Section title={t("holdingsUi.investments.contributions")} hint={t("holdingsUi.investments.contributionsHint")}>
        {linked ? (
          <LinkedTransactions items={investment.flows} empty="" />
        ) : (
          <EmptyNote
            action={
              canWrite && active ? (
                <Button size="xs" variant="outline" onClick={() => setFlow("out")}>
                  <Plus className="size-3.5" /> {t("holdingsUi.investments.addMoney")}
                </Button>
              ) : undefined
            }
          >
            {t("holdingsUi.investments.noMoves")}
          </EmptyNote>
        )}
      </Section>

      <InvestmentFormDialog open={editing} onOpenChange={setEditing} investment={investment} />
      {flow && <FlowDialog open onOpenChange={(open) => !open && setFlow(null)} investment={investment} direction={flow} />}
      <ValuationDialog
        open={valuing}
        onOpenChange={setValuing}
        endpoint={`/investments/${investment.id}`}
        name={investment.name}
        currency={investment.currency}
        currentValue={investment.value}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("holdingsUi.investments.deleteTitle", { name: investment.name })}
        description={
          linked
            ? t(linked === 1 ? "holdingsUi.investments.deleteLinkedOne" : "holdingsUi.investments.deleteLinkedMany", { count: linked })
            : t("holdingsUi.investments.deleteNoLinked")
        }
        confirmLabel={linked ? t("holdingsUi.investments.deleteAndVoid") : t("holdingsUi.investments.delete")}
        onConfirm={remove}
      />
    </div>
  );
}
