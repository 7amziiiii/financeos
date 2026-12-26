"use client";

import { formatDay, minorToInput, today } from "@financeos/core";
import { AlarmClock, CalendarClock, CircleAlert, HandCoins, Landmark, Pencil, Percent, Plus, Receipt, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, Suspense, useCallback, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { type Attachment, AttachmentField, discardNewAttachments } from "@/components/app/attachment-field";
import { EmptyNote, EmptyState, Facts, ProgressBar, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Liability, LiabilityDetail, LiabilityKind, LiabilityList, LiabilityPaymentResult, PayableList } from "@/lib/api/types/wealth";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import {
  AccountSelect,
  CategorySelect,
  ConfirmDialog,
  CurrencySelect,
  Field,
  FormError,
  KindSelect,
  LinkedTransactions,
  MoneyInput,
  NewParamOpener,
  ParamTabs,
  ProjectSelect,
  SwitchRow,
  toMinor,
  useRefresh,
} from "./shared";

const ORDER: LiabilityKind[] = ["loan", "mortgage", "credit", "business_debt", "personal_debt", "payable", "other"];
const PAYABLE_KINDS: LiabilityKind[] = ["payable", "personal_debt", "business_debt"];
const SCHEDULE_FREQUENCIES = ["monthly", "quarterly", "half_yearly", "yearly", "weekly", "once"] as const;
const FREQUENCY_KEYS = ["once", "weekly", "monthly", "quarterly", "half_yearly", "yearly", "custom"] as const;
const STATUS_KEYS = ["active", "paid_off", "overdue", "cancelled"] as const;

type Translate = ReturnType<typeof useLocale>["t"];

/** Localized kind labels; the stored kind values are unchanged. */
function useKindLabels(): Record<LiabilityKind, string> {
  const { t } = useLocale();
  return {
    loan: t("wealth.liabilityKinds.loan"),
    mortgage: t("wealth.liabilityKinds.mortgage"),
    credit: t("wealth.liabilityKinds.credit"),
    personal_debt: t("wealth.liabilityKinds.personal_debt"),
    business_debt: t("wealth.liabilityKinds.business_debt"),
    payable: t("wealth.liabilityKinds.payable"),
    other: t("wealth.liabilityKinds.other"),
  };
}

function frequencyLabel(t: Translate, value: string): string {
  return (FREQUENCY_KEYS as readonly string[]).includes(value) ? t(`liabilitiesUi.frequency.${value as (typeof FREQUENCY_KEYS)[number]}`) : value;
}

function statusLabel(t: Translate, value: string): string {
  return (STATUS_KEYS as readonly string[]).includes(value) ? t(`liabilitiesUi.status.${value as (typeof STATUS_KEYS)[number]}`) : value;
}

function paidShare(item: { paid: number; total: number }) {
  return item.total > 0 ? Math.round((item.paid / item.total) * 100) : 0;
}

function DueText({ status, dueDate, daysOverdue }: { status: string; dueDate: string | null; daysOverdue: number }) {
  const { t, locale } = useLocale();
  if (status === "paid_off") return <span className="text-xs text-muted-foreground">{t("liabilitiesUi.due.paidOff")}</span>;
  if (status === "cancelled") return <span className="text-xs text-muted-foreground">{t("liabilitiesUi.due.cancelled")}</span>;
  if (!dueDate) return <span className="text-xs text-muted-foreground">{t("liabilitiesUi.due.noDueDate")}</span>;
  return (
    <span className={cn("text-xs", status === "overdue" ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground")}>
      {status === "overdue"
        ? daysOverdue === 1
          ? t("liabilitiesUi.due.overdueOne")
          : t("liabilitiesUi.due.overdueMany", { count: daysOverdue })
        : t("liabilitiesUi.due.dueOn", { date: formatDay(dueDate, "medium", locale === "en" ? undefined : locale) })}
    </span>
  );
}

// ------------------------------------------------------------------- list

export function LiabilitiesView({
  list,
  payables,
  view,
  status,
  projectFilter,
}: {
  list: LiabilityList | null;
  payables: PayableList | null;
  view: string;
  status?: string;
  projectFilter?: boolean;
}) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const kindLabels = useKindLabels();
  const [creating, setCreating] = useState<LiabilityKind | null>(null);
  const [paying, setPaying] = useState<Liability | null>(null);
  const openCreate = useCallback(() => setCreating(view === "payables" ? "payable" : "loan"), [view]);

  const dialogs = (
    <>
      <Suspense>
        <NewParamOpener onNew={openCreate} />
      </Suspense>
      <LiabilityFormDialog open={creating !== null} onOpenChange={(open) => !open && setCreating(null)} defaultKind={creating ?? "loan"} />
      {paying && <PaymentDialog open onOpenChange={(open) => !open && setPaying(null)} liability={paying} />}
    </>
  );

  const tabs = (
    <ParamTabs
      param="view"
      label={t("liabilitiesUi.nav.view")}
      value={view}
      clear={["status"]}
      options={[
        { value: "all", label: t("liabilitiesUi.nav.allDebts") },
        { value: "payables", label: t("liabilitiesUi.nav.payables") },
      ]}
    />
  );

  const filterChip = projectFilter ? (
    <Link
      href={view === "payables" ? "/wealth/liabilities?view=payables" : "/wealth/liabilities"}
      className="rounded-full bg-muted px-2.5 py-1 text-xs hover:bg-accent"
    >
      {t("liabilitiesUi.nav.projectOnly")}
    </Link>
  ) : null;

  if (view === "payables" && payables) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {tabs}
          {filterChip}
        </div>
        <PayablesTable payables={payables} onPay={(id) => setPaying(list?.items.find((l) => l.id === id) ?? null)} onCreate={() => setCreating("payable")} />
        {dialogs}
      </div>
    );
  }
  if (!list) return null;

  if (list.items.length === 0 && !status && !projectFilter) {
    return (
      <div className="space-y-4">
        {tabs}
        <EmptyState
          icon={Landmark}
          title={t("liabilitiesUi.list.emptyTitle")}
          description={t("liabilitiesUi.list.emptyDescription")}
          action={
            canWrite ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => setCreating("loan")}>
                  <Plus className="size-3.5" /> {t("liabilitiesUi.nav.addDebt")}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setCreating("payable")}>
                  <Receipt className="size-3.5" /> {t("liabilitiesUi.nav.addBill")}
                </Button>
              </div>
            ) : undefined
          }
        />
        {dialogs}
      </div>
    );
  }

  const byKind = ORDER.map((kind) => ({
    kind,
    items: list.items.filter((item) => item.kind === kind),
  })).filter((group) => group.items.length);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Landmark}
          label={t("liabilitiesUi.list.totalOwed")}
          value={money(list.totals.outstanding)}
          hint={t("liabilitiesUi.list.openCount", { count: list.items.filter((item) => item.status !== "paid_off" && item.status !== "cancelled").length })}
          href="/wealth/net-worth"
        />
        <StatCard
          icon={AlarmClock}
          label={t("liabilitiesUi.list.overdue")}
          value={money(list.totals.overdueOutstanding)}
          hint={list.totals.overdueCount ? t("liabilitiesUi.list.pastDue", { count: list.totals.overdueCount }) : t("liabilitiesUi.list.nothingOverdue")}
          tone={list.totals.overdueCount ? "danger" : "default"}
          href={list.totals.overdueCount ? "/wealth/liabilities?status=overdue" : undefined}
        />
        <StatCard
          icon={Receipt}
          label={t("liabilitiesUi.list.billsAndDebts")}
          value={money(payables?.totals.remaining ?? 0)}
          hint={t("liabilitiesUi.list.seePayables")}
          href="/wealth/liabilities?view=payables"
        />
        <StatCard
          icon={Wallet}
          label={t("liabilitiesUi.list.largestGroup")}
          value={list.groups[0] ? kindLabels[list.groups[0].kind] : "—"}
          hint={list.groups[0] ? money(list.groups[0].outstanding) : undefined}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabs}
        {filterChip}
        {status && (
          <Link href="/wealth/liabilities" className="rounded-full bg-muted px-2.5 py-1 text-xs hover:bg-accent">
            {t("liabilitiesUi.nav.statusChip", { status: statusLabel(t, status) })}
          </Link>
        )}
      </div>

      {list.unconvertible.length > 0 && (
        <Link
          href="/settings/currency"
          className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
        >
          <CircleAlert className="size-3.5 shrink-0" />
          {t("liabilitiesUi.list.unconvertible", { list: list.unconvertible.map((u) => `${u.name} (${u.currency})`).join(locale === "ar-PS" ? "، " : ", ") })}
        </Link>
      )}

      {byKind.length === 0 && (
        <EmptyNote
          action={
            <Button size="sm" variant="outline" render={<Link href="/wealth/liabilities" />}>
              {t("liabilitiesUi.list.showAllDebts")}
            </Button>
          }
        >
          {t("liabilitiesUi.list.noDebtsWithStatus")}
        </EmptyNote>
      )}

      {byKind.map((group) => {
        const summary = list.groups.find((g) => g.kind === group.kind);
        return (
          <section key={group.kind} className="space-y-2">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-xs font-medium text-muted-foreground">{kindLabels[group.kind]}</h2>
              {summary && (
                <span className="text-xs text-muted-foreground tabular-nums">{t("liabilitiesUi.list.groupOwed", { amount: money(summary.outstanding) })}</span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {group.items.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border border-border bg-card p-4",
                    (item.status === "paid_off" || item.status === "cancelled") && "opacity-70",
                  )}
                >
                  <Link href={`/wealth/liabilities/${item.id}`} className="block hover:opacity-80">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{[item.counterparty, item.currency].filter(Boolean).join(" · ")}</p>
                      </div>
                      <StatusBadge status={item.status === "paid_off" ? "paid" : item.status} label={statusLabel(t, item.status)} />
                    </div>
                    <p className="mt-2 text-xl font-semibold tabular-nums">{money(Math.max(0, item.outstanding), item.currency)}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {t("liabilitiesUi.list.ofPaid", { total: money(item.total, item.currency), paid: money(item.paid, item.currency) })}
                    </p>
                    <ProgressBar value={paidShare(item)} tone={item.status === "overdue" ? "danger" : "good"} className="mt-2" />
                  </Link>
                  <div className="flex items-center justify-between gap-2">
                    <DueText status={item.status} dueDate={item.dueDate} daysOverdue={item.daysOverdue} />
                    {canWrite && item.status !== "paid_off" && item.status !== "cancelled" && (
                      <Button size="xs" variant="outline" onClick={() => setPaying(item)}>
                        <HandCoins className="size-3.5" /> {t("liabilitiesUi.list.pay")}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {dialogs}
    </div>
  );
}

function PayablesTable({ payables, onPay, onCreate }: { payables: PayableList; onPay: (id: string) => void; onCreate: () => void }) {
  const { money, canWrite, isBusiness } = useApp();
  const { t, locale } = useLocale();
  const kindLabels = useKindLabels();
  const dateLocale = locale === "en" ? undefined : locale;
  const { totals } = payables;
  if (!payables.items.length) {
    return (
      <EmptyState
        icon={Receipt}
        title={t("liabilitiesUi.payables.emptyTitle")}
        description={t("liabilitiesUi.payables.emptyDescription")}
        action={
          canWrite ? (
            <Button size="sm" onClick={onCreate}>
              <Plus className="size-3.5" /> {t("liabilitiesUi.nav.addBill")}
            </Button>
          ) : undefined
        }
      />
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Receipt}
          label={t("liabilitiesUi.payables.stillToPay")}
          value={money(totals.remaining)}
          hint={t("liabilitiesUi.list.openCount", { count: totals.count })}
        />
        <StatCard
          icon={AlarmClock}
          label={t("liabilitiesUi.list.overdue")}
          value={money(totals.overdue)}
          hint={t("liabilitiesUi.list.pastDue", { count: totals.overdueCount })}
          tone={totals.overdueCount ? "danger" : "default"}
        />
        <StatCard icon={CalendarClock} label={t("liabilitiesUi.payables.dueIn30Days")} value={money(totals.dueNext30Days)} />
        <StatCard
          icon={Wallet}
          label={t("liabilitiesUi.payables.tracked")}
          value={String(payables.items.length)}
          hint={t("liabilitiesUi.payables.trackedHint")}
        />
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
              <th>{t("liabilitiesUi.payables.owedTo")}</th>
              <th className="hidden md:table-cell">{t("liabilitiesUi.payables.due")}</th>
              <th className="hidden text-end! md:table-cell">{t("liabilitiesUi.payables.amount")}</th>
              <th className="hidden text-end! sm:table-cell">{t("liabilitiesUi.payables.paid")}</th>
              <th className="text-end!">{t("liabilitiesUi.payables.remaining")}</th>
              <th className="hidden lg:table-cell">{t("liabilitiesUi.payables.category")}</th>
              {isBusiness && <th className="hidden lg:table-cell">{t("liabilitiesUi.payables.project")}</th>}
              <th className="w-24">{t("liabilitiesUi.payables.status")}</th>
              {canWrite && <th className="w-16" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {payables.items.map((p) => (
              <tr key={p.id} className="[&>td]:px-3 [&>td]:py-2">
                <td className="min-w-0">
                  <Link href={`/wealth/liabilities/${p.id}`} className="block truncate font-medium hover:underline underline-offset-4">
                    {p.counterparty ?? p.name}
                  </Link>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.counterparty ? p.name : kindLabels[p.kind]}
                    <span className="md:hidden"> · {p.dueDate ? formatDay(p.dueDate, "short", dateLocale) : t("liabilitiesUi.due.noDueDate")}</span>
                  </span>
                </td>
                <td className="hidden md:table-cell">
                  <DueText status={p.status} dueDate={p.dueDate} daysOverdue={p.daysOverdue} />
                </td>
                <td className="hidden text-end tabular-nums md:table-cell">{money(p.amount, p.currency)}</td>
                <td className="hidden text-end tabular-nums sm:table-cell">{money(p.paid, p.currency)}</td>
                <td className="text-end font-medium tabular-nums">{money(p.remaining, p.currency)}</td>
                <td className="hidden text-xs text-muted-foreground lg:table-cell">{p.categoryName ?? "—"}</td>
                {isBusiness && <td className="hidden text-xs text-muted-foreground lg:table-cell">{p.projectName ?? "—"}</td>}
                <td>
                  <StatusBadge status={p.status === "paid_off" ? "paid" : p.status} label={statusLabel(t, p.status)} />
                </td>
                {canWrite && (
                  <td className="text-end">
                    {p.remaining > 0 && p.status !== "cancelled" && (
                      <Button size="xs" variant="outline" onClick={() => onPay(p.id)}>
                        {t("liabilitiesUi.list.pay")}
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AddLiabilityButton() {
  const { canWrite } = useApp();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <>
      <Button size="xs" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t("liabilitiesUi.nav.addDebt")}
      </Button>
      <LiabilityFormDialog open={open} onOpenChange={setOpen} defaultKind="loan" />
    </>
  );
}

// ------------------------------------------------------------------- forms

export function LiabilityFormDialog({
  open,
  onOpenChange,
  liability,
  defaultKind = "loan",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  liability?: Liability | null;
  defaultKind?: LiabilityKind;
}) {
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const { workspace, isBusiness } = useApp();
  const { t } = useLocale();
  const kindLabels = useKindLabels();
  const [kind, setKind] = useState<LiabilityKind>(defaultKind);
  const [name, setName] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [principal, setPrincipal] = useState("");
  const [owed, setOwed] = useState("");
  const [rate, setRate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [received, setReceived] = useState(false);
  const [receivedInto, setReceivedInto] = useState<string | null>(null);
  const [withSchedule, setWithSchedule] = useState(false);
  const [installment, setInstallment] = useState("");
  const [frequency, setFrequency] = useState<(typeof SCHEDULE_FREQUENCIES)[number]>("monthly");
  const [firstDue, setFirstDue] = useState("");
  const [autoPay, setAutoPay] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setKind(liability?.kind ?? defaultKind);
    setName(liability?.name ?? "");
    setCounterparty(liability?.counterparty ?? liability?.counterpartyName ?? "");
    setCurrency(liability?.currency ?? workspace.baseCurrency);
    setPrincipal(liability ? minorToInput(liability.principal, liability.currency) : "");
    setOwed(liability ? minorToInput(liability.openingOutstanding, liability.currency) : "");
    setRate(liability?.interestRate ? String(Number(liability.interestRate)) : "");
    setStartDate(liability ? (liability.startDate ?? "") : today(workspace.timezone));
    setDueDate(liability?.dueDate ?? "");
    setCategoryId(liability?.categoryId ?? null);
    setProjectId(liability?.projectId ?? null);
    setAccountId(liability?.accountId ?? null);
    setNotes(liability?.notes ?? "");
    setReceived(false);
    setReceivedInto(null);
    setWithSchedule(false);
    setInstallment("");
    setFrequency("monthly");
    setFirstDue("");
    setAutoPay(false);
  }, [open, liability, defaultKind, workspace.baseCurrency, workspace.timezone]);

  const isBill = PAYABLE_KINDS.includes(kind);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const principalMinor = toMinor(principal, currency);
    if (!principalMinor) return setError(t("liabilitiesUi.form.errAmount"));
    const owedMinor = owed ? toMinor(owed, currency) : principalMinor;
    if (owedMinor === null) return setError(t("liabilitiesUi.form.errOwed"));
    if (rate && !/^\d+(\.\d+)?$/.test(rate.trim())) return setError(t("liabilitiesUi.form.errRate"));
    const base = {
      kind,
      name: name.trim(),
      counterpartyName: counterparty.trim() || null,
      principal: principalMinor,
      currency,
      openingOutstanding: owedMinor,
      interestRate: rate.trim() || null,
      startDate: startDate || null,
      dueDate: dueDate || null,
      categoryId: isBill ? categoryId : null,
      projectId,
      accountId: kind === "credit" ? accountId : null,
      notes: notes.trim() || null,
    };
    let schedule = null;
    if (!liability && withSchedule) {
      const amount = toMinor(installment, currency);
      if (!amount) return setError(t("liabilitiesUi.form.errInstallment"));
      if (!firstDue) return setError(t("liabilitiesUi.form.errFirstDue"));
      schedule = { amount, frequency, firstDueDate: firstDue, autoPay };
    }
    if (!liability && received && !receivedInto) return setError(t("liabilitiesUi.form.errReceivedInto"));
    setSaving(true);
    try {
      if (liability) {
        await clientApi(`/liabilities/${liability.id}`, {
          method: "PATCH",
          body: base,
        });
        toast.success(t("liabilitiesUi.form.saved"));
        refresh();
      } else {
        const created = await clientApi<LiabilityDetail>("/liabilities", {
          method: "POST",
          body: {
            ...base,
            receivedIntoAccountId: received ? receivedInto : null,
            schedule,
          },
        });
        toast.success(isBill ? t("liabilitiesUi.form.billAdded") : t("liabilitiesUi.form.debtAdded"), {
          description: schedule ? t("liabilitiesUi.form.installmentsOnCalendar") : undefined,
        });
        refresh();
        router.push(`/wealth/liabilities/${created.id}`);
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
            <DialogTitle>
              {liability
                ? t("liabilitiesUi.form.editTitle", { name: liability.name })
                : isBill
                  ? t("liabilitiesUi.form.addBillTitle")
                  : t("liabilitiesUi.form.addDebtTitle")}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("liabilitiesUi.form.kind")} htmlFor={`${id}-kind`}>
                <KindSelect id={`${id}-kind`} value={kind} onChange={setKind} labels={kindLabels} />
              </Field>
              <Field label={t("liabilitiesUi.form.currency")} htmlFor={`${id}-currency`}>
                <CurrencySelect id={`${id}-currency`} value={currency} onChange={setCurrency} />
              </Field>
            </div>
            <Field label={t("liabilitiesUi.form.name")} htmlFor={`${id}-name`}>
              <Input
                id={`${id}-name`}
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isBill ? t("liabilitiesUi.form.namePlaceholderBill") : t("liabilitiesUi.form.namePlaceholderDebt")}
              />
            </Field>
            <Field label={isBill ? t("liabilitiesUi.form.owedTo") : t("liabilitiesUi.form.lender")} htmlFor={`${id}-counterparty`}>
              <Input
                id={`${id}-counterparty`}
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder={t("liabilitiesUi.form.counterpartyPlaceholder")}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={isBill ? t("liabilitiesUi.form.billAmount") : t("liabilitiesUi.form.borrowed")} htmlFor={`${id}-principal`}>
                <MoneyInput id={`${id}-principal`} value={principal} onChange={setPrincipal} currency={currency} required />
              </Field>
              <Field
                label={liability ? t("liabilitiesUi.form.owedWhenAdded") : t("liabilitiesUi.form.stillOwed")}
                htmlFor={`${id}-owed`}
                hint={liability ? t("liabilitiesUi.form.owedWhenAddedHint") : t("liabilitiesUi.form.stillOwedHint")}
              >
                <MoneyInput id={`${id}-owed`} value={owed} onChange={setOwed} currency={currency} placeholder={principal || "0"} />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label={t("liabilitiesUi.form.since")} htmlFor={`${id}-start`}>
                <Input id={`${id}-start`} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
              <Field label={t("liabilitiesUi.form.due")} htmlFor={`${id}-due`}>
                <Input id={`${id}-due`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </Field>
              <Field label={t("liabilitiesUi.form.interestPercent")} htmlFor={`${id}-rate`}>
                <Input id={`${id}-rate`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="9.5" />
              </Field>
            </div>
            {isBill && (
              <Field label={t("liabilitiesUi.form.expenseCategory")} htmlFor={`${id}-category`} hint={t("liabilitiesUi.form.expenseCategoryHint")}>
                <CategorySelect id={`${id}-category`} kind="expense" value={categoryId} onChange={setCategoryId} enabled={open} />
              </Field>
            )}
            {kind === "credit" && (
              <Field label={t("liabilitiesUi.form.cardAccount")} htmlFor={`${id}-card`} hint={t("liabilitiesUi.form.cardAccountHint")}>
                <AccountSelect id={`${id}-card`} value={accountId} onChange={setAccountId} noneLabel={t("liabilitiesUi.form.notAnAccount")} enabled={open} />
              </Field>
            )}
            {isBusiness && (
              <Field label={t("liabilitiesUi.form.project")} htmlFor={`${id}-project`}>
                <ProjectSelect id={`${id}-project`} value={projectId} onChange={setProjectId} enabled={open} />
              </Field>
            )}
            {!liability && !isBill && (
              <div className="space-y-2 rounded-lg border border-border px-3 py-2">
                <SwitchRow
                  id={`${id}-received`}
                  title={t("liabilitiesUi.form.receivedTitle")}
                  hint={t("liabilitiesUi.form.receivedHint")}
                  checked={received}
                  onCheckedChange={setReceived}
                />
                {received && <AccountSelect id={`${id}-into`} value={receivedInto} onChange={setReceivedInto} enabled={open} />}
              </div>
            )}
            {!liability && (
              <div className="space-y-2 rounded-lg border border-border px-3 py-2">
                <SwitchRow
                  id={`${id}-schedule`}
                  title={t("liabilitiesUi.form.scheduleTitle")}
                  hint={t("liabilitiesUi.form.scheduleHint")}
                  checked={withSchedule}
                  onCheckedChange={setWithSchedule}
                />
                {withSchedule && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("liabilitiesUi.form.installment")} htmlFor={`${id}-installment`}>
                      <MoneyInput id={`${id}-installment`} value={installment} onChange={setInstallment} currency={currency} />
                    </Field>
                    <Field label={t("liabilitiesUi.form.every")} htmlFor={`${id}-frequency`}>
                      <Select value={frequency} onValueChange={(v) => typeof v === "string" && setFrequency(v as (typeof SCHEDULE_FREQUENCIES)[number])}>
                        <SelectTrigger id={`${id}-frequency`}>
                          <SelectValue>{frequencyLabel(t, frequency)}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {SCHEDULE_FREQUENCIES.map((f) => (
                            <SelectItem key={f} value={f}>
                              {frequencyLabel(t, f)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label={t("liabilitiesUi.form.firstDue")} htmlFor={`${id}-first`}>
                      <Input id={`${id}-first`} type="date" value={firstDue} onChange={(e) => setFirstDue(e.target.value)} />
                    </Field>
                    <div className="flex items-end justify-between gap-2 pb-2 text-sm">
                      <label htmlFor={`${id}-autopay`}>{t("liabilitiesUi.form.autoDebit")}</label>
                      <Switch id={`${id}-autopay`} checked={autoPay} onCheckedChange={setAutoPay} />
                    </div>
                  </div>
                )}
              </div>
            )}
            <Field label={t("liabilitiesUi.form.notes")} htmlFor={`${id}-notes`}>
              <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {liability ? t("common.actions.save") : t("liabilitiesUi.form.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

/** A payment: the principal reduces what is owed, interest is recorded as an expense. */
export function PaymentDialog({ open, onOpenChange, liability }: { open: boolean; onOpenChange: (open: boolean) => void; liability: Liability }) {
  const id = useId();
  const refresh = useRefresh();
  const { workspace, money } = useApp();
  const { t } = useLocale();
  const bill = liability.kind === "payable";
  const [amount, setAmount] = useState("");
  const [interest, setInterest] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(today(workspace.timezone));
  const [recordAs, setRecordAs] = useState<"debt_payment" | "expense">(bill ? "expense" : "debt_payment");
  const [note, setNote] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setInterest("");
    setAccountId(null);
    setDate(today(workspace.timezone));
    setRecordAs(bill ? "expense" : "debt_payment");
    setNote("");
    setAttachments([]);
    setError(null);
  }, [open, bill, workspace.timezone]);

  const total = toMinor(amount, liability.currency);
  const interestMinor = interest ? toMinor(interest, liability.currency) : 0;
  const principal = total !== null && interestMinor !== null ? total - interestMinor : null;
  const outstanding = Math.max(0, liability.outstanding);

  // Receipts uploaded for something that was never recorded are removed again.
  const close = (next: boolean) => {
    if (!next) discardNewAttachments(attachments);
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!total) return setError(t("liabilitiesUi.payment.errAmount"));
    if (interestMinor === null || interestMinor > total) return setError(t("liabilitiesUi.payment.errInterest"));
    if (!accountId) return setError(t("liabilitiesUi.payment.errAccount"));
    if (!attachments.length) return setError(t("liabilitiesUi.payment.errReceipt"));
    setSaving(true);
    setError(null);
    try {
      const result = await clientApi<LiabilityPaymentResult>(`/liabilities/${liability.id}/payments`, {
        method: "POST",
        body: {
          amount: total,
          interest: interestMinor,
          accountId,
          date,
          recordAs,
          note: note.trim() || null,
          attachmentFileIds: attachments.length ? attachments.map((file) => file.id) : undefined,
        },
      });
      toast.success(t("liabilitiesUi.payment.recorded"), {
        description:
          result.liability.status === "paid_off"
            ? t("liabilitiesUi.payment.paidOffInFull")
            : t("liabilitiesUi.payment.stillOwedToast", { amount: money(Math.max(0, result.liability.outstanding), liability.currency) }),
      });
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
            <DialogTitle>{t("liabilitiesUi.payment.title", { name: liability.name })}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("liabilitiesUi.payment.owed", { amount: money(outstanding, liability.currency) })}
              {liability.counterparty ? ` ${t("liabilitiesUi.payment.owedTo", { name: liability.counterparty })}` : ""}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("liabilitiesUi.payment.amountPaid")} htmlFor={`${id}-amount`}>
                <MoneyInput id={`${id}-amount`} value={amount} onChange={setAmount} currency={liability.currency} required />
              </Field>
              <Field label={t("liabilitiesUi.payment.ofWhichInterest")} htmlFor={`${id}-interest`}>
                <MoneyInput id={`${id}-interest`} value={interest} onChange={setInterest} currency={liability.currency} placeholder="0" />
              </Field>
            </div>
            <Button type="button" variant="link" size="xs" className="h-auto px-0" onClick={() => setAmount(minorToInput(outstanding, liability.currency))}>
              {t("liabilitiesUi.payment.payFull", { amount: money(outstanding, liability.currency) })}
            </Button>
            {principal !== null && total ? (
              <div className="rounded-lg bg-muted px-3 py-2 text-sm">
                <p className="flex justify-between gap-2">
                  <span>{t("liabilitiesUi.payment.reducesOwed")}</span>
                  <span className="tabular-nums">{money(principal, liability.currency)}</span>
                </p>
                {interestMinor ? (
                  <p className="flex justify-between gap-2 text-muted-foreground">
                    <span>{t("liabilitiesUi.payment.interestExpense")}</span>
                    <span className="tabular-nums">{money(interestMinor, liability.currency)}</span>
                  </p>
                ) : null}
                <p className={cn("flex justify-between gap-2 border-t border-border pt-1", principal > outstanding && "text-red-600 dark:text-red-400")}>
                  <span>{principal > outstanding ? t("liabilitiesUi.payment.moreThanOwed") : t("liabilitiesUi.payment.leftToPay")}</span>
                  <span className="tabular-nums">{money(Math.max(0, outstanding - principal), liability.currency)}</span>
                </p>
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("liabilitiesUi.payment.paidFrom")} htmlFor={`${id}-account`}>
                <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} enabled={open} />
              </Field>
              <Field label={t("liabilitiesUi.payment.date")} htmlFor={`${id}-date`}>
                <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </Field>
            </div>
            <Field
              label={t("liabilitiesUi.payment.recordAs")}
              hint={
                recordAs === "expense"
                  ? liability.categoryName
                    ? t("liabilitiesUi.payment.expenseHintCategory", { category: liability.categoryName })
                    : t("liabilitiesUi.payment.expenseHint")
                  : t("liabilitiesUi.payment.debtHint")
              }
            >
              <div className="flex gap-1.5">
                <Button type="button" size="xs" variant={recordAs === "debt_payment" ? "default" : "outline"} onClick={() => setRecordAs("debt_payment")}>
                  {t("liabilitiesUi.payment.debtPayment")}
                </Button>
                <Button type="button" size="xs" variant={recordAs === "expense" ? "default" : "outline"} onClick={() => setRecordAs("expense")}>
                  {t("liabilitiesUi.payment.expenseBill")}
                </Button>
              </div>
            </Field>
            <Field label={t("liabilitiesUi.payment.note")} htmlFor={`${id}-note`}>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <AttachmentField
              value={attachments}
              onChange={setAttachments}
              label={t("liabilitiesUi.payment.receipt")}
              hint={t("liabilitiesUi.payment.receiptHint")}
            />
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {t("liabilitiesUi.payment.record")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

// ------------------------------------------------------------------ detail

export function LiabilityDetailView({ liability }: { liability: LiabilityDetail }) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const kindLabels = useKindLabels();
  const dateLocale = locale === "en" ? undefined : locale;
  const router = useRouter();
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const open = liability.status !== "paid_off" && liability.status !== "cancelled";
  const linked = liability.transactions.length;

  const remove = async () => {
    try {
      await clientApi(`/liabilities/${liability.id}`, {
        method: "DELETE",
        query: { voidLinked: linked > 0 },
      });
      toast.success(t("liabilitiesUi.detail.deleted"));
      refresh();
      router.push("/wealth/liabilities");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const setCancelled = async (cancelled: boolean) => {
    try {
      await clientApi(`/liabilities/${liability.id}`, {
        method: "PATCH",
        body: { status: cancelled ? "cancelled" : "active" },
      });
      const stopped = !cancelled && liability.commitments.some((c) => c.status === "ended");
      toast.success(cancelled ? t("liabilitiesUi.detail.markedCancelled") : t("liabilitiesUi.detail.reopened"), {
        description: stopped ? t("liabilitiesUi.detail.reopenedSchedule") : undefined,
      });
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
              {[kindLabels[liability.kind], liability.counterparty, liability.currency].filter(Boolean).join(" · ")}
              <StatusBadge status={liability.status === "paid_off" ? "paid" : liability.status} label={statusLabel(t, liability.status)} />
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{money(Math.max(0, liability.outstanding), liability.currency)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {t("liabilitiesUi.detail.owedOf", { total: money(liability.total, liability.currency), paid: money(liability.paid, liability.currency) })}
            </p>
            <ProgressBar value={paidShare(liability)} tone={liability.status === "overdue" ? "danger" : "good"} className="mt-2" />
            <div className="mt-2">
              <DueText status={liability.status} dueDate={liability.dueDate} daysOverdue={liability.daysOverdue} />
            </div>
            {liability.baseOutstanding === null && (
              <Link href="/settings/currency" className="block text-xs text-amber-600 hover:underline dark:text-amber-400">
                {t("liabilitiesUi.detail.noRate", { currency: liability.currency })}
              </Link>
            )}
          </div>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              {open && (
                <Button size="sm" onClick={() => setPaying(true)}>
                  <HandCoins className="size-3.5" /> {t("liabilitiesUi.detail.recordPayment")}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> {t("liabilitiesUi.detail.edit")}
              </Button>
              {liability.status === "cancelled" ? (
                <Button size="sm" variant="ghost" onClick={() => void setCancelled(false)}>
                  {t("liabilitiesUi.detail.reopen")}
                </Button>
              ) : (
                open && (
                  <Button size="sm" variant="ghost" onClick={() => setCancelling(true)}>
                    {t("liabilitiesUi.detail.cancelDebt")}
                  </Button>
                )
              )}
              <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                <Trash2 className="size-3.5" /> {t("liabilitiesUi.detail.delete")}
              </Button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 self-start">
          <StatCard
            icon={Landmark}
            label={t("liabilitiesUi.detail.borrowedOrBilled")}
            value={money(liability.total, liability.currency)}
            hint={liability.borrowed ? t("liabilitiesUi.detail.receivedIntoAccounts", { amount: money(liability.borrowed, liability.currency) }) : undefined}
          />
          <StatCard
            icon={Wallet}
            label={t("liabilitiesUi.detail.paidDown")}
            value={money(liability.paid, liability.currency)}
            hint={
              liability.lastPaymentDate
                ? t("liabilitiesUi.detail.lastOn", { date: formatDay(liability.lastPaymentDate, "medium", dateLocale) })
                : t("liabilitiesUi.detail.noPaymentsYet")
            }
          />
          <StatCard
            icon={Percent}
            label={t("liabilitiesUi.detail.interestPaid")}
            value={money(liability.interestPaid, liability.currency)}
            hint={
              liability.interestRate
                ? t("liabilitiesUi.detail.ratePerYear", { rate: Number(liability.interestRate) })
                : t("liabilitiesUi.detail.recordedAsExpense")
            }
          />
          <StatCard
            icon={CalendarClock}
            label={t("liabilitiesUi.detail.nextInstallment")}
            value={liability.nextDueDate ? formatDay(liability.nextDueDate, "medium", dateLocale) : "—"}
            hint={
              liability.commitments.length
                ? t("liabilitiesUi.detail.scheduleCount", { count: liability.commitments.length })
                : t("liabilitiesUi.detail.noSchedule")
            }
            href={liability.commitments.length ? "/commitments?kind=loan_payment" : undefined}
          />
        </div>
      </div>

      {liability.commitments.length > 0 && (
        <Section
          title={t("liabilitiesUi.detail.installmentSchedule")}
          hint={t("liabilitiesUi.detail.schedulesHint")}
          href="/commitments?kind=loan_payment"
          linkLabel={t("liabilitiesUi.detail.commitments")}
        >
          <ul className="divide-y divide-border">
            {liability.commitments.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm">{c.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {frequencyLabel(t, c.frequency)}
                    {c.autoPay ? ` · ${t("liabilitiesUi.detail.autoDebit")}` : ""}
                    {c.nextDueDate ? ` · ${t("liabilitiesUi.detail.nextDate", { date: formatDay(c.nextDueDate, "medium", dateLocale) })}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-sm tabular-nums">{money(c.amount, c.currency)}</span>
                  <StatusBadge status={c.status} />
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t("liabilitiesUi.detail.paymentHistory")} hint={t("liabilitiesUi.detail.paymentHistoryHint")}>
        {linked ? (
          <LinkedTransactions items={liability.transactions} empty="" />
        ) : (
          <EmptyNote
            action={
              canWrite && open ? (
                <Button size="xs" variant="outline" onClick={() => setPaying(true)}>
                  <HandCoins className="size-3.5" /> {t("liabilitiesUi.detail.recordAPayment")}
                </Button>
              ) : undefined
            }
          >
            {t("liabilitiesUi.detail.noPaymentsRecorded")}
          </EmptyNote>
        )}
      </Section>

      <Section title={t("liabilitiesUi.detail.details")}>
        <Facts
          items={[
            {
              label: t("liabilitiesUi.detail.openingBalance"),
              value: money(liability.openingOutstanding, liability.currency),
            },
            {
              label: t("liabilitiesUi.detail.since"),
              value: liability.startDate ? formatDay(liability.startDate, "medium", dateLocale) : "—",
            },
            {
              label: t("liabilitiesUi.detail.due"),
              value: liability.dueDate ? formatDay(liability.dueDate, "medium", dateLocale) : "—",
            },
            liability.categoryName ? { label: t("liabilitiesUi.detail.category"), value: liability.categoryName } : false,
            liability.projectName ? { label: t("liabilitiesUi.detail.project"), value: liability.projectName } : false,
            liability.unconvertedFlows > 0 && {
              label: t("liabilitiesUi.detail.notConverted"),
              value:
                liability.unconvertedFlows === 1
                  ? t("liabilitiesUi.detail.unconvertedOne")
                  : t("liabilitiesUi.detail.unconvertedMany", { count: liability.unconvertedFlows }),
            },
            liability.notes ? { label: t("liabilitiesUi.detail.notes"), value: liability.notes } : false,
          ]}
        />
      </Section>

      <LiabilityFormDialog open={editing} onOpenChange={setEditing} liability={liability} />
      <PaymentDialog open={paying} onOpenChange={setPaying} liability={liability} />
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={t("liabilitiesUi.detail.cancelTitle")}
        description={t("liabilitiesUi.detail.cancelDescription")}
        confirmLabel={t("liabilitiesUi.detail.cancelDebt")}
        onConfirm={() => setCancelled(true)}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("liabilitiesUi.detail.deleteTitle", { name: liability.name })}
        description={
          linked
            ? linked === 1
              ? t("liabilitiesUi.detail.deleteLinkedOne")
              : t("liabilitiesUi.detail.deleteLinkedMany", { count: linked })
            : t("liabilitiesUi.detail.deleteUnlinked")
        }
        confirmLabel={linked ? t("liabilitiesUi.detail.deleteAndVoid") : t("liabilitiesUi.detail.delete")}
        onConfirm={remove}
      />
    </div>
  );
}
