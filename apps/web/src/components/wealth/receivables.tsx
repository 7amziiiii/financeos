"use client";

import { formatDay, minorToInput, today } from "@financeos/core";
import { AlarmClock, CircleAlert, CircleCheck, FileText, HandCoins, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, Suspense, useCallback, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { type Attachment, AttachmentField, discardNewAttachments } from "@/components/app/attachment-field";
import { EmptyNote, EmptyState, Facts, ProgressBar, Section, StatCard, StatusBadge, type Tone } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";

import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { AgingBucket, Receivable, ReceivableDetail, ReceivableKind, ReceivableList, ReceivableStatus } from "@/lib/api/types/wealth";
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
  LinkedTransactions,
  MoneyInput,
  NewParamOpener,
  ParamTabs,
  ProjectSelect,
  SwitchRow,
  toMinor,
  useFocusHighlight,
  useRefresh,
} from "./shared";

const STATUS_TAB_VALUES: Array<"all" | ReceivableStatus> = ["all", "overdue", "pending", "partially_paid", "paid", "cancelled"];
const TAB_KEYS = {
  all: "all",
  overdue: "overdue",
  pending: "pending",
  partially_paid: "partiallyPaid",
  paid: "paid",
  cancelled: "cancelled",
} as const;

/** Kind labels for the receivable kinds, localized. */
function useReceivableKindLabels(): Record<ReceivableKind, string> {
  const { t } = useLocale();
  return {
    invoice: t("liabilitiesUi.receivables.kind.invoice"),
    loan: t("liabilitiesUi.receivables.kind.loan"),
    other: t("liabilitiesUi.receivables.kind.other"),
  };
}

function DueLine({ item }: { item: Receivable }) {
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  if (item.status === "paid")
    return (
      <span className="text-xs text-muted-foreground">
        {t("liabilitiesUi.receivables.markPaid")}
        {item.lastPaymentDate ? ` ${formatDay(item.lastPaymentDate, "short", dateLocale)}` : ""}
      </span>
    );
  if (item.status === "cancelled") return <span className="text-xs text-muted-foreground">{t("liabilitiesUi.due.cancelled")}</span>;
  if (item.status === "overdue")
    return (
      <span className="text-xs font-medium text-red-600 dark:text-red-400">
        {item.daysOverdue === 1 ? t("liabilitiesUi.due.overdueOne") : t("liabilitiesUi.due.overdueMany", { count: item.daysOverdue })}
      </span>
    );
  return (
    <span className="text-xs text-muted-foreground">
      {item.dueDate ? t("liabilitiesUi.due.dueOn", { date: formatDay(item.dueDate, "short", dateLocale) }) : t("liabilitiesUi.due.noDueDate")}
    </span>
  );
}

// ------------------------------------------------------------------- list

export function ReceivablesView({ list, status, focus, projectFilter }: { list: ReceivableList; status: string; focus?: string; projectFilter?: boolean }) {
  const { money, canWrite, isBusiness } = useApp();
  const { t, locale } = useLocale();
  const kindLabels = useReceivableKindLabels();
  const [creating, setCreating] = useState<ReceivableKind | null>(null);
  const [paying, setPaying] = useState<Receivable | null>(null);
  const openCreate = useCallback(() => setCreating("invoice"), []);
  const highlighted = useFocusHighlight(focus);
  const { totals } = list;
  const items = status === "all" ? list.items : list.items.filter((item) => item.status === status);

  const statusTabs: Array<{ value: "all" | ReceivableStatus; label: string }> = STATUS_TAB_VALUES.map((value) => ({
    value,
    label: t(`liabilitiesUi.receivables.tabs.${TAB_KEYS[value === "all" ? "all" : value]}`),
  }));

  const buckets: Array<{ key: AgingBucket; label: string; tone: Tone }> = [
    { key: "current", label: t("liabilitiesUi.receivables.buckets.current"), tone: "good" },
    { key: "0-30", label: t("liabilitiesUi.receivables.buckets.late30"), tone: "warn" },
    { key: "31-60", label: t("liabilitiesUi.receivables.buckets.late60"), tone: "warn" },
    { key: "61-90", label: t("liabilitiesUi.receivables.buckets.late90"), tone: "danger" },
    { key: "90+", label: t("liabilitiesUi.receivables.buckets.over90"), tone: "danger" },
  ];

  const dialogs = (
    <>
      <Suspense>
        <NewParamOpener onNew={openCreate} />
      </Suspense>
      <ReceivableFormDialog open={creating !== null} onOpenChange={(open) => !open && setCreating(null)} defaultKind={creating ?? "invoice"} />
      {paying && <ReceivablePaymentDialog open onOpenChange={(open) => !open && setPaying(null)} receivable={paying} />}
    </>
  );

  const createButtons = canWrite ? (
    <div className="flex flex-wrap justify-center gap-2">
      <Button size="sm" onClick={() => setCreating("invoice")}>
        <FileText className="size-3.5" /> {t("liabilitiesUi.receivables.addInvoice")}
      </Button>
      <Button size="sm" variant="outline" onClick={() => setCreating("loan")}>
        <HandCoins className="size-3.5" /> {t("liabilitiesUi.receivables.recordLent")}
      </Button>
    </div>
  ) : undefined;

  if (list.items.length === 0 && !projectFilter) {
    return (
      <>
        <EmptyState
          icon={HandCoins}
          title={t("liabilitiesUi.receivables.emptyTitle")}
          description={t("liabilitiesUi.receivables.emptyDescription")}
          action={createButtons}
        />
        {dialogs}
      </>
    );
  }

  const agingMax = Math.max(1, ...buckets.map((b) => totals.aging[b.key]));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Wallet}
          label={t("liabilitiesUi.receivables.owedToYou")}
          value={money(totals.outstanding)}
          hint={t("liabilitiesUi.receivables.openCount", {
            count: totals.byStatus.pending.count + totals.byStatus.partially_paid.count + totals.byStatus.overdue.count,
          })}
          tone="good"
        />
        <StatCard
          icon={AlarmClock}
          label={t("liabilitiesUi.receivables.overdue")}
          value={money(totals.overdueAmount)}
          hint={totals.overdueCount ? t("liabilitiesUi.receivables.pastDue", { count: totals.overdueCount }) : t("liabilitiesUi.receivables.nothingOverdue")}
          tone={totals.overdueCount ? "danger" : "default"}
          href={totals.overdueCount ? "/wealth/receivables?status=overdue" : undefined}
        />
        <StatCard
          icon={CircleAlert}
          label={t("liabilitiesUi.receivables.partlyPaid")}
          value={money(totals.byStatus.partially_paid.outstanding)}
          hint={t("liabilitiesUi.receivables.stillOpen", { count: totals.byStatus.partially_paid.count })}
          href="/wealth/receivables?status=partially_paid"
        />
        <StatCard
          icon={CircleCheck}
          label={t("liabilitiesUi.receivables.paidInFull")}
          value={String(totals.byStatus.paid.count)}
          hint={money(totals.byStatus.paid.amount)}
          href="/wealth/receivables?status=paid"
        />
      </div>

      <Section title={t("liabilitiesUi.receivables.ageing")} hint={t("liabilitiesUi.receivables.ageingHint")}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {buckets.map((bucket) => (
            <div key={bucket.key} className="min-w-0 space-y-1">
              <p className="truncate text-xs text-muted-foreground">{bucket.label}</p>
              <p
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  bucket.tone === "danger" && totals.aging[bucket.key] > 0 && "text-red-600 dark:text-red-400",
                )}
              >
                {money(totals.aging[bucket.key])}
              </p>
              <ProgressBar value={(totals.aging[bucket.key] / agingMax) * 100} tone={bucket.tone} />
            </div>
          ))}
        </div>
      </Section>

      <div className="flex flex-wrap items-center gap-2">
        <ParamTabs
          param="status"
          label={t("liabilitiesUi.payables.status")}
          value={status}
          options={statusTabs.map((tab) => ({
            ...tab,
            count: tab.value === "all" ? list.items.length : totals.byStatus[tab.value].count,
          }))}
        />
        {projectFilter && (
          <Link href="/wealth/receivables" className="rounded-full bg-muted px-2.5 py-1 text-xs hover:bg-accent">
            {t("liabilitiesUi.nav.projectOnly")}
          </Link>
        )}
        {canWrite && (
          <div className="ms-auto flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setCreating("loan")}>
              <HandCoins className="size-3.5" /> {t("liabilitiesUi.receivables.lendMoney")}
            </Button>
          </div>
        )}
      </div>

      {list.unconvertible.length > 0 && (
        <Link
          href="/settings/currency"
          className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
        >
          <CircleAlert className="size-3.5 shrink-0" />
          {t("liabilitiesUi.receivables.unconvertible", {
            list: list.unconvertible.map((u) => `${u.title} (${u.currency})`).join(locale === "ar-PS" ? "، " : ", "),
          })}
        </Link>
      )}

      {items.length === 0 ? (
        <EmptyNote>
          {status === "all"
            ? t("liabilitiesUi.receivables.nothingRightNow")
            : t("liabilitiesUi.receivables.nothingInStatus", {
                status: statusTabs.find((tab) => tab.value === status)?.label.toLowerCase() ?? "",
              })}
        </EmptyNote>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{t("liabilitiesUi.receivables.owedBy")}</th>
                <th className="hidden md:table-cell">{t("liabilitiesUi.receivables.due")}</th>
                {isBusiness && <th className="hidden lg:table-cell">{t("liabilitiesUi.receivables.projectFact")}</th>}
                <th className="hidden text-end! md:table-cell">{t("liabilitiesUi.receivables.amount")}</th>
                <th className="text-end!">{t("liabilitiesUi.receivables.remaining")}</th>
                <th className="hidden w-28 sm:table-cell">{t("liabilitiesUi.payables.status")}</th>
                {canWrite && <th className="w-16" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => (
                <tr
                  key={item.id}
                  data-focus-id={item.id}
                  className={cn("transition-colors [&>td]:px-3 [&>td]:py-2", highlighted === item.id && "bg-amber-500/10")}
                >
                  <td className="min-w-0">
                    <Link href={`/wealth/receivables/${item.id}`} className="block truncate font-medium hover:underline underline-offset-4">
                      {item.counterpartyName}
                    </Link>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[item.title, item.reference, item.kind !== "invoice" ? kindLabels[item.kind] : null].filter(Boolean).join(" · ")}
                    </span>
                    <span className="md:hidden">
                      <DueLine item={item} />
                    </span>
                  </td>
                  <td className="hidden md:table-cell">
                    <DueLine item={item} />
                  </td>
                  {isBusiness && <td className="hidden text-xs text-muted-foreground lg:table-cell">{item.projectName ?? "—"}</td>}
                  <td className="hidden text-end tabular-nums md:table-cell">{money(item.amount, item.currency)}</td>
                  <td className="text-end">
                    <span className="block font-medium tabular-nums">{money(item.remaining, item.currency)}</span>
                    {item.paid > 0 && item.remaining > 0 && (
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {t("liabilitiesUi.receivables.paidAmount", { amount: money(item.paid, item.currency) })}
                      </span>
                    )}
                  </td>
                  <td className="hidden sm:table-cell">
                    <StatusBadge status={item.status} />
                  </td>
                  {canWrite && (
                    <td className="text-end">
                      {item.remaining > 0 && item.status !== "cancelled" && (
                        <Button size="xs" variant="outline" onClick={() => setPaying(item)}>
                          {t("liabilitiesUi.receivables.markPaid")}
                        </Button>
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

export function AddReceivableButton() {
  const { canWrite } = useApp();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <>
      <Button size="xs" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t("liabilitiesUi.receivables.addInvoice")}
      </Button>
      <ReceivableFormDialog open={open} onOpenChange={setOpen} defaultKind="invoice" />
    </>
  );
}

// ------------------------------------------------------------------- forms

export function ReceivableFormDialog({
  open,
  onOpenChange,
  receivable,
  defaultKind = "invoice",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receivable?: Receivable | null;
  defaultKind?: ReceivableKind;
}) {
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const { workspace, isBusiness } = useApp();
  const { t } = useLocale();
  const kindLabels = useReceivableKindLabels();
  const [kind, setKind] = useState<ReceivableKind>(defaultKind);
  const [counterparty, setCounterparty] = useState("");
  const [title, setTitle] = useState("");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [issueDate, setIssueDate] = useState(today(workspace.timezone));
  const [dueDate, setDueDate] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [fromAccount, setFromAccount] = useState(true);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setKind(receivable?.kind ?? defaultKind);
    setCounterparty(receivable?.counterpartyName ?? "");
    setTitle(receivable?.title ?? "");
    setReference(receivable?.reference ?? "");
    setAmount(receivable ? minorToInput(receivable.amount, receivable.currency) : "");
    setCurrency(receivable?.currency ?? workspace.baseCurrency);
    setIssueDate(receivable?.issueDate ?? today(workspace.timezone));
    setDueDate(receivable?.dueDate ?? "");
    setCategoryId(receivable?.categoryId ?? null);
    setProjectId(receivable?.projectId ?? null);
    setNotes(receivable?.notes ?? "");
    setFromAccount(true);
    setAccountId(null);
  }, [open, receivable, defaultKind, workspace.baseCurrency, workspace.timezone]);

  const invoice = kind === "invoice";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const minor = toMinor(amount, currency);
    if (!minor) return setError(t("liabilitiesUi.receivables.errAmount"));
    if (!receivable && !invoice && fromAccount && !accountId) return setError(t("liabilitiesUi.receivables.errAccount"));
    const body = {
      kind,
      counterpartyName: counterparty.trim(),
      // Stored title: generated from the reference or counterparty when left empty.
      title: title.trim() || (invoice ? `Invoice ${reference.trim()}`.trim() : `Loan to ${counterparty.trim()}`),
      reference: reference.trim() || null,
      amount: minor,
      currency,
      issueDate,
      dueDate: dueDate || null,
      categoryId: invoice ? categoryId : null,
      projectId,
      notes: notes.trim() || null,
    };
    setSaving(true);
    try {
      if (receivable) {
        await clientApi(`/receivables/${receivable.id}`, {
          method: "PATCH",
          body,
        });
        toast.success(t("liabilitiesUi.receivables.saved"));
        refresh();
      } else {
        const created = await clientApi<ReceivableDetail>("/receivables", {
          method: "POST",
          body: {
            ...body,
            lentFromAccountId: !invoice && fromAccount ? accountId : null,
          },
        });
        toast.success(invoice ? t("liabilitiesUi.receivables.invoiceAdded") : t("liabilitiesUi.receivables.loanRecorded"));
        refresh();
        router.push(`/wealth/receivables/${created.id}`);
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
              {receivable
                ? t("liabilitiesUi.receivables.editTitle")
                : invoice
                  ? t("liabilitiesUi.receivables.addInvoiceTitle")
                  : t("liabilitiesUi.receivables.recordLoanTitle")}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            {!receivable && (
              <div className="flex gap-1.5">
                {(["invoice", "loan", "other"] as const).map((k) => (
                  <Button key={k} type="button" size="xs" variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)}>
                    {kindLabels[k]}
                  </Button>
                ))}
              </div>
            )}
            <Field label={invoice ? t("liabilitiesUi.receivables.customer") : t("liabilitiesUi.receivables.whoOwesYou")} htmlFor={`${id}-who`}>
              <Input
                id={`${id}-who`}
                required
                maxLength={120}
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder={invoice ? t("liabilitiesUi.receivables.customerPlaceholder") : t("liabilitiesUi.receivables.whoOwesPlaceholder")}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("liabilitiesUi.receivables.forLabel")} htmlFor={`${id}-title`}>
                <Input
                  id={`${id}-title`}
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={invoice ? t("liabilitiesUi.receivables.forPlaceholderInvoice") : t("liabilitiesUi.receivables.forPlaceholderLoan")}
                />
              </Field>
              <Field label={invoice ? t("liabilitiesUi.receivables.invoiceNo") : t("liabilitiesUi.receivables.reference")} htmlFor={`${id}-ref`}>
                <Input
                  id={`${id}-ref`}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={
                    invoice ? t("liabilitiesUi.receivables.referencePlaceholderInvoice") : t("liabilitiesUi.receivables.referencePlaceholderOptional")
                  }
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("liabilitiesUi.receivables.amount")} htmlFor={`${id}-amount`}>
                <MoneyInput id={`${id}-amount`} value={amount} onChange={setAmount} currency={currency} required />
              </Field>
              <Field label={t("liabilitiesUi.receivables.currency")} htmlFor={`${id}-currency`}>
                <CurrencySelect id={`${id}-currency`} value={currency} onChange={setCurrency} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={invoice ? t("liabilitiesUi.receivables.issued") : t("liabilitiesUi.receivables.lentOn")} htmlFor={`${id}-issued`}>
                <Input id={`${id}-issued`} type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
              </Field>
              <Field label={t("liabilitiesUi.receivables.due")} htmlFor={`${id}-due`}>
                <Input id={`${id}-due`} type="date" value={dueDate} min={issueDate} onChange={(e) => setDueDate(e.target.value)} />
              </Field>
            </div>
            {invoice && (
              <Field label={t("liabilitiesUi.receivables.incomeCategory")} htmlFor={`${id}-category`} hint={t("liabilitiesUi.receivables.incomeCategoryHint")}>
                <CategorySelect id={`${id}-category`} kind="income" value={categoryId} onChange={setCategoryId} enabled={open} />
              </Field>
            )}
            {isBusiness && (
              <Field label={t("liabilitiesUi.receivables.project")} htmlFor={`${id}-project`}>
                <ProjectSelect id={`${id}-project`} value={projectId} onChange={setProjectId} enabled={open} />
              </Field>
            )}
            {!receivable && !invoice && (
              <div className="space-y-2 rounded-lg border border-border px-3 py-2">
                <SwitchRow
                  id={`${id}-lent`}
                  title={t("liabilitiesUi.receivables.fromAccountTitle")}
                  hint={t("liabilitiesUi.receivables.fromAccountHint")}
                  checked={fromAccount}
                  onCheckedChange={setFromAccount}
                />
                {fromAccount && <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} enabled={open} />}
              </div>
            )}
            <Field label={t("liabilitiesUi.receivables.notes")} htmlFor={`${id}-notes`}>
              <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {receivable ? t("common.actions.save") : invoice ? t("liabilitiesUi.receivables.addInvoice") : t("liabilitiesUi.receivables.recordLoan")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

export function ReceivablePaymentDialog({ open, onOpenChange, receivable }: { open: boolean; onOpenChange: (open: boolean) => void; receivable: Receivable }) {
  const id = useId();
  const refresh = useRefresh();
  const { workspace, money } = useApp();
  const { t } = useLocale();
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(today(workspace.timezone));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount(minorToInput(receivable.remaining, receivable.currency));
    setAccountId(null);
    setDate(today(workspace.timezone));
    setReference("");
    setNote("");
    setAttachments([]);
    setError(null);
  }, [open, receivable, workspace.timezone]);

  // Receipts uploaded for something that was never recorded are removed again.
  const close = (next: boolean) => {
    if (!next) discardNewAttachments(attachments);
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const minor = toMinor(amount, receivable.currency);
    if (!minor) return setError(t("liabilitiesUi.receivables.errReceived"));
    if (!accountId) return setError(t("liabilitiesUi.receivables.errArrived"));
    if (!attachments.length) return setError(t("liabilitiesUi.receivables.errProof"));
    setSaving(true);
    setError(null);
    try {
      await clientApi(`/receivables/${receivable.id}/payments`, {
        method: "POST",
        body: {
          amount: minor,
          accountId,
          date,
          reference: reference.trim() || null,
          note: note.trim() || null,
          attachmentFileIds: attachments.length ? attachments.map((file) => file.id) : undefined,
        },
      });
      toast.success(minor >= receivable.remaining ? t("liabilitiesUi.receivables.paidInFullToast") : t("liabilitiesUi.receivables.partPaymentToast"));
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
            <DialogTitle>{t("liabilitiesUi.receivables.paymentTitle", { name: receivable.counterpartyName })}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("liabilitiesUi.receivables.stillOwedFor", { amount: money(receivable.remaining, receivable.currency), title: receivable.title })}{" "}
              {receivable.kind === "invoice" ? t("liabilitiesUi.receivables.paymentIsIncome") : t("liabilitiesUi.receivables.repaymentNotIncome")}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("liabilitiesUi.receivables.amountReceived")} htmlFor={`${id}-amount`}>
                <MoneyInput id={`${id}-amount`} value={amount} onChange={setAmount} currency={receivable.currency} required />
              </Field>
              <Field label={t("liabilitiesUi.receivables.receivedOn")} htmlFor={`${id}-date`}>
                <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </Field>
            </div>
            <Field label={t("liabilitiesUi.receivables.intoAccount")} htmlFor={`${id}-account`}>
              <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} enabled={open} />
            </Field>
            <Field label={t("liabilitiesUi.receivables.referenceField")} htmlFor={`${id}-ref`}>
              <Input
                id={`${id}-ref`}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={t("liabilitiesUi.receivables.referencePlaceholder")}
              />
            </Field>
            <Field label={t("liabilitiesUi.receivables.noteField")} htmlFor={`${id}-note`}>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <AttachmentField
              value={attachments}
              onChange={setAttachments}
              label={t("liabilitiesUi.receivables.proofRequired")}
              hint={t("liabilitiesUi.receivables.proofHint")}
            />
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {t("liabilitiesUi.receivables.recordPaymentButton")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

// ------------------------------------------------------------------ detail

export function ReceivableDetailView({ receivable }: { receivable: ReceivableDetail }) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const router = useRouter();
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const open = receivable.status !== "paid" && receivable.status !== "cancelled";
  const linked = receivable.transactions.length;
  const share = receivable.settledExternally ? 100 : receivable.amount > 0 ? Math.round((receivable.paid / receivable.amount) * 100) : 0;

  const remove = async () => {
    try {
      await clientApi(`/receivables/${receivable.id}`, {
        method: "DELETE",
        query: { voidLinked: linked > 0 },
      });
      toast.success(t("liabilitiesUi.receivables.deleted"));
      refresh();
      router.push("/wealth/receivables");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const setCancelled = async (cancelled: boolean) => {
    try {
      await clientApi(`/receivables/${receivable.id}`, {
        method: "PATCH",
        body: { status: cancelled ? "cancelled" : "pending" },
      });
      toast.success(cancelled ? t("liabilitiesUi.receivables.cancelled") : t("liabilitiesUi.receivables.reopened"));
      refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const kindLabels = useReceivableKindLabels();

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4">
          <div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              {[kindLabels[receivable.kind], receivable.reference, receivable.currency].filter(Boolean).join(" · ")}
              <StatusBadge status={receivable.status} />
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{money(receivable.remaining, receivable.currency)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {receivable.settledExternally
                ? t("liabilitiesUi.receivables.paidElsewhere")
                : t("liabilitiesUi.receivables.stillOwedOf", {
                    amount: money(receivable.amount, receivable.currency),
                    paid: money(receivable.paid, receivable.currency),
                  })}
            </p>
            <ProgressBar value={share} tone={receivable.status === "overdue" ? "danger" : "good"} className="mt-2" />
            <div className="mt-2">
              <DueLine item={receivable} />
            </div>
            {receivable.baseRemaining === null && (
              <Link href="/settings/currency" className="block text-xs text-amber-600 hover:underline dark:text-amber-400">
                {t("liabilitiesUi.receivables.noExchangeRate", { currency: receivable.currency })}
              </Link>
            )}
          </div>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              {open && (
                <Button size="sm" onClick={() => setPaying(true)}>
                  <HandCoins className="size-3.5" /> {t("liabilitiesUi.receivables.recordPayment")}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> {t("liabilitiesUi.receivables.edit")}
              </Button>
              {receivable.status === "cancelled" ? (
                <Button size="sm" variant="ghost" onClick={() => void setCancelled(false)}>
                  {t("liabilitiesUi.receivables.reopen")}
                </Button>
              ) : (
                open && (
                  <Button size="sm" variant="ghost" onClick={() => setCancelling(true)}>
                    {t("liabilitiesUi.receivables.cancel")}
                  </Button>
                )
              )}
              <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                <Trash2 className="size-3.5" /> {t("liabilitiesUi.receivables.deleteButton")}
              </Button>
            </div>
          )}
        </div>
        <Section title={t("liabilitiesUi.detail.details")}>
          <Facts
            items={[
              {
                label: receivable.kind === "invoice" ? t("liabilitiesUi.receivables.customerFact") : t("liabilitiesUi.receivables.owedByFact"),
                value: receivable.counterpartyName,
              },
              { label: t("liabilitiesUi.receivables.forFact"), value: receivable.title },
              {
                label: receivable.kind === "invoice" ? t("liabilitiesUi.receivables.issuedFact") : t("liabilitiesUi.receivables.lentOnFact"),
                value: formatDay(receivable.issueDate, "medium", dateLocale),
              },
              {
                label: t("liabilitiesUi.receivables.due"),
                value: receivable.dueDate ? formatDay(receivable.dueDate, "medium", dateLocale) : "—",
              },
              receivable.categoryName ? { label: t("liabilitiesUi.receivables.categoryFact"), value: receivable.categoryName } : false,
              receivable.projectName ? { label: t("liabilitiesUi.receivables.projectFact"), value: receivable.projectName } : false,
              receivable.lastPaymentDate
                ? {
                    label: t("liabilitiesUi.receivables.lastPayment"),
                    value: formatDay(receivable.lastPaymentDate, "medium", dateLocale),
                  }
                : false,
              receivable.notes ? { label: t("liabilitiesUi.receivables.notesFact"), value: receivable.notes } : false,
            ]}
          />
        </Section>
      </div>

      <Section
        title={t("liabilitiesUi.receivables.paymentsHeading")}
        hint={receivable.kind === "invoice" ? t("liabilitiesUi.receivables.paymentsIncomeHint") : t("liabilitiesUi.receivables.paymentsLoanHint")}
      >
        {linked ? (
          <LinkedTransactions items={receivable.transactions} empty="" />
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
            {t("liabilitiesUi.receivables.nothingReceived")}
          </EmptyNote>
        )}
      </Section>

      <ReceivableFormDialog open={editing} onOpenChange={setEditing} receivable={receivable} />
      <ReceivablePaymentDialog open={paying} onOpenChange={setPaying} receivable={receivable} />
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={t("liabilitiesUi.receivables.cancelTitle")}
        description={t("liabilitiesUi.receivables.cancelDescription")}
        confirmLabel={t("liabilitiesUi.receivables.cancelConfirm")}
        onConfirm={() => setCancelled(true)}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("liabilitiesUi.receivables.deleteTitle")}
        description={
          linked
            ? linked === 1
              ? t("liabilitiesUi.receivables.deleteLinkedOne")
              : t("liabilitiesUi.receivables.deleteLinkedMany", { count: linked })
            : t("liabilitiesUi.receivables.deleteUnlinked")
        }
        confirmLabel={linked ? t("liabilitiesUi.receivables.deleteAndVoid") : t("liabilitiesUi.receivables.deleteButton")}
        onConfirm={remove}
      />
    </div>
  );
}
