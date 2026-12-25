"use client";

import {
  currencyDecimals,
  endOfMonth,
  minorToInput,
  monthKey,
  parseMoneyInput,
  SELECTABLE_CURRENCIES,
  type TransactionType,
  TYPE_RULES,
  today,
} from "@financeos/core";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { type Attachment, AttachmentField, discardNewAttachments } from "@/components/app/attachment-field";
import { savedAmounts } from "@/components/transactions/saved-amounts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Account, Category, Project, Transaction, TransactionDetail } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMonth } from "@/lib/format-client";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache, useApi } from "@/lib/use-api";

const NONE = "__none__";
const PRIMARY: TransactionType[] = ["expense", "income", "transfer"];
/** Types that cannot be saved without an invoice, receipt or proof of payment. */
const NEEDS_PROOF: TransactionType[] = ["income", "expense"];
const MORE: TransactionType[] = ["refund", "adjustment", "investment", "asset_purchase", "debt_payment", "loan", "equity"];

const TYPE_KEYS: Record<TransactionType, string> = {
  expense: "expense",
  income: "income",
  transfer: "transfer",
  refund: "refund",
  adjustment: "adjustment",
  investment: "investment",
  asset_purchase: "assetPurchase",
  debt_payment: "debtPayment",
  loan: "loan",
  equity: "equity",
};

type FormState = {
  type: TransactionType;
  direction: "in" | "out";
  amount: string;
  currency: string;
  /** Null until typed in: the field then shows the saved amount, if there is one. */
  accountAmount: string | null;
  accountId: string;
  toAccountId: string;
  toAccountAmount: string | null;
  date: string;
  merchant: string;
  categoryId: string;
  projectId: string;
  description: string;
  notes: string;
  reference: string;
};

function initialState(type: TransactionType, baseCurrency: string, timezone: string, tx?: Transaction | null): FormState {
  if (tx) {
    return {
      type: tx.type,
      direction: tx.direction,
      amount: minorToInput(tx.amount, tx.currency),
      currency: tx.currency,
      accountAmount: null,
      accountId: tx.accountId ?? "",
      toAccountId: tx.toAccountId ?? "",
      toAccountAmount: null,
      date: tx.date,
      merchant: tx.merchant ?? "",
      categoryId: tx.categoryId ?? NONE,
      projectId: tx.projectId ?? NONE,
      description: tx.description ?? "",
      notes: tx.notes ?? "",
      reference: tx.reference ?? "",
    };
  }
  return {
    type,
    direction: TYPE_RULES[type].defaultDirection,
    amount: "",
    currency: baseCurrency,
    accountAmount: null,
    accountId: "",
    toAccountId: "",
    toAccountAmount: null,
    date: today(timezone),
    merchant: "",
    categoryId: NONE,
    projectId: NONE,
    description: "",
    notes: "",
    reference: "",
  };
}

/**
 * Income is entered per profit month: it is booked on the month's last day, or
 * today while that month is still running, so monthly reports count it there.
 */
function dayInMonth(month: string, timezone: string): string {
  const now = today(timezone);
  return month === monthKey(now) ? now : endOfMonth(`${month}-01`);
}

/**
 * Records or edits any kind of transaction. Only the fields the type needs
 * are shown; amounts are typed in major units and sent as minor units.
 * Invoices and receipts upload as they are chosen and are linked on save.
 */
export function TransactionFormDialog({
  open,
  onOpenChange,
  initialType = "expense",
  transaction,
  attachments: savedAttachments,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialType?: TransactionType;
  transaction?: Transaction | null;
  /** The transaction's current attachments when the caller already has them; otherwise they are loaded. */
  attachments?: Attachment[];
  onSaved?: (transaction: Transaction) => void;
}) {
  const id = useId();
  const router = useRouter();
  const { t } = useLocale();
  const { workspace, isBusiness, dateLocale } = useApp();
  const accounts = useApi<Account[]>(open ? "/accounts" : null);
  const categories = useApi<Category[]>(open ? "/categories" : null);
  const projects = useApi<Project[]>(open && isBusiness ? "/projects" : null);
  const [form, setForm] = useState<FormState>(() => initialState(initialType, workspace.baseCurrency, workspace.timezone, transaction));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  // Editing sends the attachment list only once it is known and changed, so an edit never unlinks files by accident.
  const [attachmentsTouched, setAttachmentsTouched] = useState(false);
  const detail = useApi<TransactionDetail>(open && transaction && !savedAttachments ? `/transactions/${transaction.id}` : null);
  const savedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setForm(initialState(initialType, workspace.baseCurrency, workspace.timezone, transaction));
    setError(null);
    setShowMore(Boolean(transaction && MORE.includes(transaction.type)));
    setAttachments(savedAttachments ?? []);
    setAttachmentsTouched(false);
    savedRef.current = false;
  }, [open, initialType, transaction, savedAttachments, workspace.baseCurrency, workspace.timezone]);

  useEffect(() => {
    if (open && !attachmentsTouched && detail.data) setAttachments(detail.data.attachments);
  }, [open, attachmentsTouched, detail.data]);

  const changeAttachments = (next: Attachment[]) => {
    setAttachments(next);
    setAttachmentsTouched(true);
  };

  // Closing without saving removes files uploaded in this form.
  const close = (next: boolean) => {
    if (!next && !savedRef.current) discardNewAttachments(attachments);
    onOpenChange(next);
  };

  // Default the account to the first one once they load.
  useEffect(() => {
    if (!open || form.accountId || !accounts.data?.length) return;
    const first = accounts.data[0];
    if (first) setForm((f) => ({ ...f, accountId: first.id, currency: transaction ? f.currency : first.currency }));
  }, [open, accounts.data, form.accountId, transaction]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const account = accounts.data?.find((a) => a.id === form.accountId);
  const toAccount = accounts.data?.find((a) => a.id === form.toAccountId);
  const rules = TYPE_RULES[form.type];
  const categoryKind = form.type === "income" || (form.type === "refund" && form.direction === "out") ? "income" : "expense";
  const usesCategory = ["expense", "income", "refund"].includes(form.type);
  const needsAccountAmount = Boolean(account && account.currency !== form.currency);
  const needsToAmount = form.type === "transfer" && toAccount && account && toAccount.currency !== account.currency;

  const saved = savedAmounts(transaction, form, accounts.data ?? []);
  const accountAmountText = form.accountAmount ?? saved.accountAmount;
  const toAccountAmountText = form.toAccountAmount ?? saved.toAccountAmount;

  const categoryOptions = useMemo(() => {
    const list = (categories.data ?? []).filter((c) => c.kind === categoryKind && !c.archived);
    const parents = list.filter((c) => !c.parentId);
    return parents.flatMap((parent) => [{ ...parent, depth: 0 }, ...list.filter((c) => c.parentId === parent.id).map((child) => ({ ...child, depth: 1 }))]);
  }, [categories.data, categoryKind]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const amount = parseMoneyInput(form.amount, form.currency);
    if (!amount) return setError(`${t("shell.form.amountRequired")} (${form.currency})`);
    if (!form.accountId) return setError(t("shell.form.accountRequired"));
    if (form.type === "transfer" && !form.toAccountId) return setError(t("shell.form.destinationRequired"));
    // Income and expenses need their invoice, receipt or proof of payment. Edits wait until the saved files have loaded.
    const attachmentsKnown = !transaction || Boolean(savedAttachments || detail.data || attachmentsTouched);
    if (NEEDS_PROOF.includes(form.type) && attachmentsKnown && attachments.length === 0)
      return setError(t("shell.form.attachProof", { proof: t(form.type === "income" ? "shell.form.proof" : "shell.form.receipt") }));
    const accountCurrency = account?.currency ?? form.currency;
    const toAccountCurrency = toAccount?.currency ?? form.currency;
    const accountAmount = needsAccountAmount && accountAmountText.trim() ? parseMoneyInput(accountAmountText, accountCurrency) : null;
    const toAccountAmount = needsToAmount && toAccountAmountText.trim() ? parseMoneyInput(toAccountAmountText, toAccountCurrency) : null;
    // Text that is not an amount must not be read as "convert it for me".
    if (needsAccountAmount && accountAmountText.trim() && !accountAmount) return setError(`${t("shell.form.amountRequired")} (${accountCurrency})`);
    if (needsToAmount && toAccountAmountText.trim() && !toAccountAmount) return setError(`${t("shell.form.amountRequired")} (${toAccountCurrency})`);

    const body = {
      type: form.type,
      direction: rules.directions.length > 1 ? form.direction : rules.defaultDirection,
      accountId: form.accountId,
      toAccountId: form.type === "transfer" ? form.toAccountId : null,
      amount,
      currency: form.currency,
      accountAmount,
      toAccountAmount,
      date: form.date,
      merchant: form.merchant.trim() || null,
      categoryId: usesCategory && form.categoryId !== NONE ? form.categoryId : null,
      projectId: form.projectId !== NONE ? form.projectId : null,
      description: form.description.trim() || null,
      notes: form.notes.trim() || null,
      reference: form.reference.trim() || null,
      ...(!transaction || attachmentsTouched ? { attachmentFileIds: attachments.map((file) => file.id) } : {}),
    };
    setSaving(true);
    try {
      const result = transaction
        ? await clientApi<Transaction>(`/transactions/${transaction.id}`, { method: "PATCH", body })
        : await clientApi<Transaction>("/transactions", { method: "POST", body });
      toast.success(
        transaction ? t("shell.form.transactionUpdated") : t("shell.form.transactionRecorded", { type: t(`shell.form.${TYPE_KEYS[form.type]}` as never) }),
      );
      invalidateApiCache("/accounts");
      if (transaction) invalidateApiCache(`/transactions/${transaction.id}`);
      savedRef.current = true;
      onOpenChange(false);
      onSaved?.(result);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const typeButton = (type: TransactionType) => (
    <button
      key={type}
      type="button"
      role="tab"
      aria-selected={form.type === type}
      onClick={() => setForm((f) => ({ ...f, type, direction: TYPE_RULES[type].defaultDirection, categoryId: NONE }))}
      className={cn(
        "flex-1 rounded-md px-2.5 py-1 text-xs transition-colors",
        form.type === type ? "bg-background font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {t(`shell.form.${TYPE_KEYS[type]}` as never)}
    </button>
  );

  const accountSelect = (value: string, onChange: (v: string) => void, exclude?: string, labelId?: string) => (
    <Select value={value || null} onValueChange={(v) => typeof v === "string" && onChange(v)}>
      <SelectTrigger id={labelId}>
        <SelectValue>
          {(() => {
            const a = accounts.data?.find((x) => x.id === value);
            return a ? `${a.name} · ${a.currency}` : accounts.loading ? t("shell.form.loading") : t("shell.form.chooseAccount");
          })()}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(accounts.data ?? [])
          .filter((a) => a.id !== exclude)
          .map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name} · {a.currency}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{transaction ? t("shell.form.editTransaction") : t("shell.form.newTransaction")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            <div className="space-y-2">
              <div role="tablist" aria-label={t("shell.form.type")} className="flex items-center gap-1 rounded-lg bg-muted/50 p-1">
                {PRIMARY.map(typeButton)}
                <button
                  type="button"
                  onClick={() => setShowMore((v) => !v)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground",
                    MORE.includes(form.type) && "bg-background font-medium text-foreground shadow-xs",
                  )}
                >
                  {MORE.includes(form.type) ? t(`shell.form.${TYPE_KEYS[form.type]}` as never) : t("shell.form.more")}
                </button>
              </div>
              {showMore && (
                <div role="tablist" aria-label={t("shell.form.moreTypes")} className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/50 p-1">
                  {MORE.map(typeButton)}
                </div>
              )}
              {rules.directions.length > 1 && ["refund", "adjustment", "investment", "debt_payment", "loan", "equity"].includes(form.type) && (
                <div className="flex gap-1">
                  {(["out", "in"] as const).map((direction) => (
                    <Button
                      key={direction}
                      type="button"
                      size="xs"
                      variant={form.direction === direction ? "default" : "outline"}
                      onClick={() =>
                        // The two kinds of refund use different categories, so a chosen one no longer applies.
                        setForm((f) => ({ ...f, direction, categoryId: f.type === "refund" && f.direction !== direction ? NONE : f.categoryId }))
                      }
                    >
                      {t(
                        `shell.form.${({ refund: direction === "in" ? "refundReceived" : "refundIssued", adjustment: direction === "in" ? "increaseBalance" : "decreaseBalance", investment: direction === "in" ? "withdrawalSale" : "contribution", debt_payment: direction === "in" ? "repaymentReceived" : "paymentMade", loan: direction === "in" ? "borrowed" : "lent", equity: direction === "in" ? "ownerCapitalIn" : "ownerDrawingOut" } as Record<string, string>)[form.type]}` as never,
                      )}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-[1fr_7rem] gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-amount`}>{t("shell.form.amount")}</Label>
                <Input
                  id={`${id}-amount`}
                  inputMode="decimal"
                  autoFocus
                  placeholder={currencyDecimals(form.currency) ? "0.00" : "0"}
                  value={form.amount}
                  onChange={(e) => set("amount", e.target.value)}
                  className="text-base font-medium tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-currency`}>{t("shell.form.currency")}</Label>
                <Select value={form.currency} onValueChange={(v) => typeof v === "string" && set("currency", v)}>
                  <SelectTrigger id={`${id}-currency`}>
                    <SelectValue>{form.currency}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {[...new Set([form.currency, ...SELECTABLE_CURRENCIES])].map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className={cn("grid gap-3", form.type === "transfer" ? "grid-cols-2" : "grid-cols-1")}>
              <div className="space-y-1">
                <Label htmlFor={`${id}-account`}>
                  {form.type === "transfer"
                    ? t("shell.form.from")
                    : rules.directions.includes("in") && form.direction === "in"
                      ? t("shell.form.intoAccount")
                      : t("shell.form.account")}
                </Label>
                {accountSelect(form.accountId, (v) => set("accountId", v), undefined, `${id}-account`)}
              </div>
              {form.type === "transfer" && (
                <div className="space-y-1">
                  <Label htmlFor={`${id}-to`}>{t("shell.form.to")}</Label>
                  {accountSelect(form.toAccountId, (v) => set("toAccountId", v), form.accountId, `${id}-to`)}
                </div>
              )}
            </div>

            {needsAccountAmount && account && (
              <div className="space-y-1">
                <Label htmlFor={`${id}-charged`}>{t("shell.form.chargedTo", { name: account.name, currency: account.currency })}</Label>
                <Input
                  id={`${id}-charged`}
                  inputMode="decimal"
                  placeholder={t("shell.form.chargedHint")}
                  value={accountAmountText}
                  onChange={(e) => set("accountAmount", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">{t("shell.form.chargedHelp")}</p>
              </div>
            )}
            {needsToAmount && toAccount && (
              <div className="space-y-1">
                <Label htmlFor={`${id}-received`}>{t("shell.form.receivedIn", { name: toAccount.name, currency: toAccount.currency })}</Label>
                <Input
                  id={`${id}-received`}
                  inputMode="decimal"
                  placeholder={t("shell.form.convertHint")}
                  value={toAccountAmountText}
                  onChange={(e) => set("toAccountAmount", e.target.value)}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {form.type === "income" ? (
                <div className="space-y-1">
                  <Label htmlFor={`${id}-month`}>{t("shell.form.profitMonth")}</Label>
                  <Input
                    id={`${id}-month`}
                    type="month"
                    required
                    value={monthKey(form.date)}
                    onChange={(e) => e.target.value && set("date", dayInMonth(e.target.value, workspace.timezone))}
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor={`${id}-date`}>{t("shell.form.date")}</Label>
                  <Input id={`${id}-date`} type="date" value={form.date} onChange={(e) => set("date", e.target.value)} />
                </div>
              )}
              {form.type !== "transfer" && (
                <div className="space-y-1">
                  <Label htmlFor={`${id}-merchant`}>{t(form.type === "income" ? "shell.form.from" : "shell.form.merchantPayee")}</Label>
                  <Input
                    id={`${id}-merchant`}
                    value={form.merchant}
                    onChange={(e) => set("merchant", e.target.value)}
                    placeholder={t(form.type === "income" ? "shell.form.clientEmployer" : "shell.form.merchantExample")}
                  />
                </div>
              )}
            </div>
            {form.type === "income" && (
              <p className="-mt-2 text-xs text-muted-foreground">
                {t("shell.form.monthReportHint", { month: formatMonth(monthKey(form.date), dateLocale) })}
                {transaction ? "" : t("shell.form.recordedDateHint")}
              </p>
            )}

            {usesCategory && (
              <div className="space-y-1">
                <Label htmlFor={`${id}-category`}>{t("shell.form.category")}</Label>
                <Select value={form.categoryId} onValueChange={(v) => typeof v === "string" && set("categoryId", v)}>
                  <SelectTrigger id={`${id}-category`}>
                    <SelectValue>{categoryOptions.find((c) => c.id === form.categoryId)?.name ?? t("shell.form.uncategorized")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("shell.form.uncategorized")}</SelectItem>
                    {categoryOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className={cn(c.depth === 1 && "ps-4 text-muted-foreground")}>{c.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {isBusiness && (
              <div className="space-y-1">
                <Label htmlFor={`${id}-project`}>{t("shell.form.project")}</Label>
                <Select value={form.projectId} onValueChange={(v) => typeof v === "string" && set("projectId", v)}>
                  <SelectTrigger id={`${id}-project`}>
                    <SelectValue>{projects.data?.find((p) => p.id === form.projectId)?.name ?? t("shell.form.noProject")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("shell.form.noProject")}</SelectItem>
                    {(projects.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor={`${id}-description`}>{t("shell.form.description")}</Label>
              <Input id={`${id}-description`} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-reference`}>{t("shell.form.reference")}</Label>
                <Input
                  id={`${id}-reference`}
                  value={form.reference}
                  onChange={(e) => set("reference", e.target.value)}
                  placeholder={t("shell.form.referencePlaceholder")}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-notes`}>{t("shell.form.notes")}</Label>
              <Textarea id={`${id}-notes`} rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>
            <AttachmentField
              value={attachments}
              onChange={changeAttachments}
              label={`${t(form.type === "income" ? "shell.form.invoiceProof" : "shell.form.invoiceReceipt")}${NEEDS_PROOF.includes(form.type) ? t("shell.form.required") : ""}`}
              disabled={Boolean(transaction && !savedAttachments && !detail.data && !attachmentsTouched)}
              hint={transaction && !savedAttachments && !detail.data ? t("shell.form.loadingAttachments") : t("shell.form.attachmentHint")}
            />
            {(error || (transaction && !accounts.data && accounts.error)) && (
              <p role="alert" className="rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive-foreground">
                {error ?? errorMessage(accounts.error)}
              </p>
            )}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {t("shell.form.cancel")}
            </Button>
            {/* Until the accounts load, the saved converted amounts are unknown and an edit would replace them. */}
            <Button type="submit" size="sm" loading={saving} disabled={Boolean(transaction && !accounts.data)}>
              {t(transaction ? "shell.form.saveChanges" : "shell.form.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

/** Mounted once in the app shell; listens for openAddTransaction(). */
export function GlobalTransactionForm() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<TransactionType>("expense");

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: TransactionType }>).detail;
      setType(detail?.type ?? "expense");
      setOpen(true);
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      const map: Record<string, TransactionType> = { e: "expense", i: "income", t: "transfer" };
      const next = map[event.key.toLowerCase()];
      if (next && !document.querySelector("[data-slot=dialog-popup],[data-slot=sheet-popup]")) {
        event.preventDefault();
        setType(next);
        setOpen(true);
      }
    };
    window.addEventListener("ew:add-transaction", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("ew:add-transaction", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return <TransactionFormDialog open={open} onOpenChange={setOpen} initialType={type} />;
}
