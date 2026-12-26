"use client";

import { COMMON_CURRENCIES, latinDigitsLocale } from "@financeos/core";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  CloudUpload,
  FileSpreadsheet,
  FileText,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type DragEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyNote, StatusBadge } from "@/components/app/blocks";
import { latinDigits } from "@/components/settings/digits";
import { TransactionDetailDrawer } from "@/components/transactions/transaction-detail";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { clientApi, errorMessage } from "@/lib/api/client";
import { fileUrl } from "@/lib/api/files";
import type { Account, Category, Project } from "@/lib/api/types";
import type {
  AmountSign,
  DateFormat,
  ImportBatch,
  ImportCommitResult,
  ImportCounts,
  ImportDetail,
  ImportMapping,
  ImportRow,
  ImportRowStatus,
  ImportRowsPage,
  ImportUpload,
} from "@/lib/api/types/integrations";
import { cn } from "@/lib/cn";
import { formatDay, timeAgo } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { Pager } from "./detail-tabs";
import { keepChoices } from "./import-sheet";
import { ConfirmDialog, fromTo } from "./shared";

const NONE = "__none__";
const ZERO: ImportCounts = { valid: 0, invalid: 0, duplicate: 0, imported: 0, skipped: 0 };

type MappedField = keyof ImportMapping;

const FIELDS: Array<{ key: MappedField; label: MessageKey; hint: MessageKey; required?: boolean }> = [
  { key: "date", label: "integrations.importWizard.date", hint: "integrations.importWizard.transactionOrValueDate", required: true },
  { key: "description", label: "integrations.importWizard.description", hint: "integrations.importWizard.narrationParticularsDetails" },
  { key: "amount", label: "integrations.importWizard.amount", hint: "integrations.importWizard.oneSignedColumnUseThisOr" },
  { key: "debit", label: "integrations.importWizard.moneyOutDebit", hint: "integrations.importWizard.withdrawalDrColumn" },
  { key: "credit", label: "integrations.importWizard.moneyInCredit", hint: "integrations.importWizard.depositCrColumn" },
  { key: "merchant", label: "integrations.importWizard.merchantPayee", hint: "integrations.importWizard.toFromBeneficiary" },
  { key: "reference", label: "integrations.importWizard.reference", hint: "integrations.importWizard.trxidChequeOrReferenceNumber" },
  { key: "currency", label: "integrations.importWizard.currency", hint: "integrations.importWizard.onlyIfRowsDifferInCurrency" },
  { key: "category", label: "integrations.importWizard.category", hint: "integrations.importWizard.matchedToYourCategoriesByName" },
  { key: "type", label: "integrations.importWizard.type", hint: "integrations.importWizard.drCrOrIncomeExpenseMarker" },
  { key: "balance", label: "integrations.importWizard.runningBalance", hint: "integrations.importWizard.keptForReference" },
];

const DATE_FORMATS: Array<{ value: DateFormat; label: string }> = [
  { value: "auto", label: "integrations.importWizard.detectDayFirst" },
  { value: "DD/MM/YYYY", label: "DD/MM/YYYY · 13/09/2026" },
  { value: "DD-MM-YYYY", label: "DD-MM-YYYY · 13-09-2026" },
  { value: "DD.MM.YYYY", label: "DD.MM.YYYY · 13.09.2026" },
  { value: "MM/DD/YYYY", label: "MM/DD/YYYY · 09/13/2026" },
  { value: "YYYY-MM-DD", label: "YYYY-MM-DD · 2026-09-13" },
];

const ROW_TABS: Array<{ value: ImportRowStatus; label: MessageKey }> = [
  { value: "valid", label: "integrations.importWizard.ready" },
  { value: "duplicate", label: "integrations.importWizard.duplicates" },
  { value: "invalid", label: "integrations.importWizard.invalid" },
  { value: "skipped", label: "integrations.importWizard.skipped" },
  { value: "imported", label: "integrations.importWizard.imported" },
];

type Step = "upload" | "map" | "preview" | "done";

function stepFor(batch: ImportBatch | null, backToMap: boolean): Step {
  if (!batch) return "upload";
  if (batch.status === "uploaded" || batch.status === "mapped") return "map";
  if (batch.status === "previewed" || batch.status === "failed") return backToMap ? "map" : "preview";
  return "done";
}

function Steps({ step }: { step: Step }) {
  const { t } = useLocale();
  const steps: Array<{ key: Step; label: string }> = [
    { key: "upload", label: t("integrations.importWizard.upload") },
    { key: "map", label: t("integrations.importWizard.mapColumns") },
    { key: "preview", label: t("integrations.importWizard.preview") },
    { key: "done", label: t("integrations.importWizard.import") },
  ];
  const current = steps.findIndex((s) => s.key === step);
  return (
    <ol className="flex flex-wrap items-center gap-1.5 text-xs">
      {steps.map((s, index) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span
            className={cn(
              "flex size-5 items-center justify-center rounded-full text-[11px] font-medium tabular-nums",
              index < current
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : index === current
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {index < current ? <Check className="size-3" /> : index + 1}
          </span>
          <span className={cn(index === current ? "font-medium text-foreground" : "text-muted-foreground")}>{s.label}</span>
          {index < steps.length - 1 && <span className="mx-1 h-px w-4 bg-border" />}
        </li>
      ))}
    </ol>
  );
}

/**
 * Statement import: upload a CSV or .xlsx → map its columns → preview every
 * row (duplicates and errors flagged) → import. The URL follows the batch, so
 * an import can be resumed from /integrations/import/[id].
 */
export function ImportWizard({
  initial,
  accounts,
  categories,
  projects,
}: {
  initial: ImportDetail | null;
  accounts: Account[];
  categories: Category[];
  projects: Project[];
}) {
  const { t } = useLocale();
  const { locale: numberLocale } = useApp();
  const router = useRouter();
  const [detail, setDetail] = useState<ImportDetail | null>(initial);
  const [detected, setDetected] = useState<ImportUpload["detected"] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [backToMap, setBackToMap] = useState(false);
  const [lastSummary, setLastSummary] = useState<ImportCommitResult["summary"]>(null);

  const batch = detail?.batch ?? null;
  const step = stepFor(batch, backToMap);

  const reload = useCallback(async () => {
    if (!batch) return;
    try {
      setDetail(await clientApi<ImportDetail>(`/imports/${batch.id}`));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }, [batch]);

  // A background import: poll until it finishes.
  useEffect(() => {
    if (batch?.status !== "importing") return;
    const timer = setInterval(() => void reload(), 2000);
    return () => clearInterval(timer);
  }, [batch?.status, reload]);

  const onUploaded = (upload: ImportUpload, source: File) => {
    setDetail({
      batch: upload.batch,
      suggestedMapping: upload.suggestedMapping,
      suggestedOptions: upload.suggestedOptions,
      sampleRows: upload.sampleRows,
      counts: { ...ZERO, valid: upload.batch.totalRows },
    });
    setDetected(upload.detected);
    setFile(source);
    setBackToMap(false);
    setLastSummary(null);
    window.history.replaceState(null, "", `/integrations/import/${upload.batch.id}`);
  };

  const startOver = () => {
    setDetail(null);
    setDetected(null);
    setFile(null);
    setBackToMap(false);
    setLastSummary(null);
    window.history.replaceState(null, "", "/integrations/import");
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Steps step={step} />
        {batch && (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <FileSpreadsheet className="size-3.5 shrink-0" />
            {batch.fileId ? (
              <a
                href={fileUrl(batch.fileId, { download: true })}
                className="truncate underline-offset-4 hover:text-foreground hover:underline"
                title={t("integrations.importWizard.downloadTheOriginalFile")}
              >
                {batch.filename}
              </a>
            ) : (
              <span className="truncate">{batch.filename}</span>
            )}
            <span className="tabular-nums">
              · {t("integrations.importWizard.rowsCount", { count: batch.totalRows.toLocaleString(latinDigitsLocale(numberLocale)) })}
            </span>
          </span>
        )}
      </div>
      {step === "upload" && <UploadStep onUploaded={onUploaded} />}
      {step === "map" && detail && (
        <MapStep
          // Each upload (another sheet included) starts from its own column guesses.
          key={detail.batch.id}
          detail={detail}
          detected={detected}
          file={file}
          accounts={accounts}
          categories={categories}
          projects={projects}
          onUploaded={onUploaded}
          onPreviewed={(next) => {
            setDetail(next);
            setBackToMap(false);
          }}
          onCancelled={startOver}
        />
      )}
      {step === "preview" && detail && (
        <PreviewStep
          detail={detail}
          onBack={() => setBackToMap(true)}
          onCancelled={startOver}
          onCommitted={(result) => {
            setLastSummary(result.summary);
            setDetail((current) => (current ? { ...current, batch: result.batch } : current));
            void reload();
            router.refresh();
          }}
        />
      )}
      {step === "done" && detail && <DoneStep detail={detail} summary={lastSummary} onReload={reload} onStartOver={startOver} />}
    </div>
  );
}

// ------------------------------------------------------------------ upload

async function uploadFile(file: File, sheet?: string): Promise<ImportUpload> {
  const form = new FormData();
  form.append("file", file);
  if (sheet) form.append("sheet", sheet);
  return clientApi<ImportUpload>("/imports", { method: "POST", body: form });
}

function UploadStep({ onUploaded }: { onUploaded: (upload: ImportUpload, file: File) => void }) {
  const { t } = useLocale();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdf, setPdf] = useState(false);

  const handle = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPdf(false);
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      setPdf(true);
      return;
    }
    setUploading(true);
    try {
      onUploaded(await uploadFile(file), file);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-3">
      <label
        htmlFor={inputId}
        onDragOver={(e: DragEvent) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          setDragging(false);
          void handle(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-accent/30",
        )}
      >
        {uploading ? <Loader2 className="size-8 animate-spin text-muted-foreground" /> : <CloudUpload className="size-8 text-muted-foreground" />}
        <span className="text-sm font-medium">
          {uploading ? t("integrations.importWizard.readingTheFile") : t("integrations.importWizard.dropAStatementHereOrChoose")}
        </span>
        <span className="max-w-md text-xs text-muted-foreground">{t("integrations.importWizard.csvOrExcelXlsxExportsFrom")}</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept=".csv,.tsv,.txt,.xlsx,.pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
          className="sr-only"
          disabled={uploading}
          onChange={(e: ChangeEvent<HTMLInputElement>) => void handle(e.target.files?.[0])}
        />
      </label>
      {pdf && (
        <div className="flex flex-wrap items-start gap-3 rounded-xl border border-sky-500/30 bg-sky-500/5 px-4 py-3 text-sm">
          <FileText className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t("integrations.importWizard.pdfStatementsAreReadByAi")}</p>
            <p className="text-xs text-muted-foreground">{t("integrations.importWizard.aiCaptureExtractsTheTransactionsFrom")}</p>
          </div>
          <Button size="sm" render={<Link href="/capture?mode=screenshot" />}>
            <Sparkles className="size-3.5" /> {t("integrations.importWizard.openAiCapture")}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive-foreground">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

// --------------------------------------------------------------------- map

function MapStep({
  detail,
  detected,
  file,
  accounts,
  categories,
  projects,
  onUploaded,
  onPreviewed,
  onCancelled,
}: {
  detail: ImportDetail;
  detected: ImportUpload["detected"] | null;
  file: File | null;
  accounts: Account[];
  categories: Category[];
  projects: Project[];
  onUploaded: (upload: ImportUpload, file: File) => void;
  onPreviewed: (detail: ImportDetail) => void;
  onCancelled: () => void;
}) {
  const { t } = useLocale();
  const { isBusiness, workspace, locale: numberLocale } = useApp();
  const id = useId();
  const { batch } = detail;
  const hasSavedMapping = Object.keys(batch.mapping ?? {}).length > 0;
  const [accountId, setAccountId] = useState(batch.accountId ?? (accounts.length === 1 ? (accounts[0]?.id ?? "") : ""));
  const [mapping, setMapping] = useState<ImportMapping>(hasSavedMapping ? batch.mapping : detail.suggestedMapping);
  const [dateFormat, setDateFormat] = useState<DateFormat>(batch.options.dateFormat ?? detail.suggestedOptions.dateFormat);
  const [amountSign, setAmountSign] = useState<AmountSign>(batch.options.amountSign ?? detail.suggestedOptions.amountSign);
  const [currency, setCurrency] = useState(batch.options.defaultCurrency ?? NONE);
  const [categoryId, setCategoryId] = useState(batch.options.defaultCategoryId ?? NONE);
  const [projectId, setProjectId] = useState(batch.options.defaultProjectId ?? NONE);
  const [skipRows, setSkipRows] = useState(String(batch.options.skipRows ?? 0));
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const account = accounts.find((a) => a.id === accountId);
  const headers = batch.headers;
  const sample = detail.sampleRows;
  const localDateFormat = (label?: string) => (label === "integrations.importWizard.detectDayFirst" ? t(label) : label);
  const fieldFor = (header: string) => FIELDS.find((f) => mapping[f.key] === header);
  const example = (header: string | undefined) => (header ? sample.map((row) => row.raw[header]).find((value) => value?.trim()) : undefined);
  const hasAmount = Boolean(mapping.amount || mapping.debit || mapping.credit);

  const setField = (key: MappedField, value: string) => setMapping((current) => ({ ...current, [key]: value === NONE ? undefined : value }));

  const switchSheet = async (sheet: string) => {
    if (!file || sheet === batch.options.sheet) return;
    setSwitching(true);
    try {
      const upload = await uploadFile(file, sheet);
      await clientApi(`/imports/${batch.id}`, { method: "DELETE" }).catch(() => undefined);
      const chosen = (value: string) => (value === NONE ? "" : value);
      onUploaded(keepChoices(upload, { accountId, currency: chosen(currency), categoryId: chosen(categoryId), projectId: chosen(projectId) }), file);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSwitching(false);
    }
  };

  const preview = async () => {
    setError(null);
    if (!accountId) return setError(t("integrations.importWizard.chooseTheAccountThisStatementBelongs"));
    if (!mapping.date) return setError(t("integrations.importWizard.mapTheDateColumn"));
    if (!hasAmount) return setError(t("integrations.importWizard.mapAnAmountColumnOrThe"));
    setSaving(true);
    try {
      await clientApi(`/imports/${batch.id}/mapping`, {
        method: "PUT",
        body: {
          accountId,
          mapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)),
          options: {
            dateFormat,
            amountSign,
            defaultCurrency: currency === NONE ? undefined : currency,
            defaultCategoryId: categoryId === NONE ? null : categoryId,
            defaultProjectId: projectId === NONE ? null : projectId,
            skipRows: Math.max(0, Math.min(50, Number(skipRows) || 0)),
          },
        },
      });
      onPreviewed(await clientApi<ImportDetail>(`/imports/${batch.id}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cancel = async () => {
    try {
      await clientApi(`/imports/${batch.id}`, { method: "DELETE" });
      toast.success(t("integrations.importWizard.importCancelled"));
      onCancelled();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="space-y-4">
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t("integrations.importWizard.whichAccountIsThis")}</h2>
            {detected && (
              <span className="text-[11px] text-muted-foreground">
                {t("integrations.importWizard.headerFoundOnRow")} {detected.headerRow}
                {detected.delimiter
                  ? t("integrations.importWizard.delimitedBy", {
                      delimiter: detected.delimiter === "\t" ? t("integrations.importWizard.tabDelimiter") : detected.delimiter,
                    })
                  : ""}
              </span>
            )}
          </div>
          <Select value={accountId || NONE} onValueChange={(v) => typeof v === "string" && setAccountId(v === NONE ? "" : v)}>
            <SelectTrigger aria-label={t("integrations.importWizard.account")}>
              <SelectValue>{account ? `${account.name} · ${account.currency}` : t("integrations.importWizard.chooseAnAccount")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name} · {a.currency}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!accounts.length && (
            <p className="text-xs text-muted-foreground">
              {t("integrations.importWizard.addTheAccountFirstOnThe")}{" "}
              <Link href="/accounts" className="underline underline-offset-4">
                {t("integrations.importWizard.accounts")}
              </Link>{" "}
              {t("integrations.importWizard.page")}
            </p>
          )}
          {detected?.sameFileAs && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              {t("integrations.importWizard.thisExactFileWasUploadedBefore")}
            </p>
          )}
          {detected && detected.sheets.length > 1 && (
            <div className="space-y-1">
              <Label htmlFor={`${id}-sheet`}>{t("integrations.importWizard.sheet")}</Label>
              <Select
                value={batch.options.sheet ?? detected.sheet ?? ""}
                onValueChange={(v) => typeof v === "string" && void switchSheet(v)}
                disabled={!file || switching}
              >
                <SelectTrigger id={`${id}-sheet`}>
                  <SelectValue>{batch.options.sheet ?? detected.sheet}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {detected.sheets.map((sheet) => (
                    <SelectItem key={sheet} value={sheet}>
                      {sheet}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div>
            <h2 className="text-sm font-semibold">{t("integrations.importWizard.matchTheColumns")}</h2>
            <p className="text-xs text-muted-foreground">{t("integrations.importWizard.weGuessedFromTheHeadersUse")}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {FIELDS.map((field) => {
              const value = mapping[field.key];
              const sampleValue = example(value);
              return (
                <div key={field.key} className="space-y-1">
                  <Label htmlFor={`${id}-${field.key}`}>
                    {t(field.label)}
                    {field.required && <span className="text-muted-foreground"> *</span>}
                  </Label>
                  <Select value={value ?? NONE} onValueChange={(v) => typeof v === "string" && setField(field.key, v)}>
                    <SelectTrigger id={`${id}-${field.key}`} size="sm">
                      <SelectValue>{value ?? t("integrations.importWizard.notInThisFile")}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{t("integrations.importWizard.notInThisFile")}</SelectItem>
                      {headers.map((header) => (
                        <SelectItem key={header} value={header}>
                          {header}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {sampleValue ? t("integrations.importWizard.sampleValue", { value: sampleValue }) : t(field.hint)}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">{t("integrations.importWizard.options")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`${id}-date`}>{t("integrations.importWizard.dateFormat")}</Label>
              <Select value={dateFormat} onValueChange={(v) => typeof v === "string" && setDateFormat(v as DateFormat)}>
                <SelectTrigger id={`${id}-date`} size="sm">
                  <SelectValue>{localDateFormat(DATE_FORMATS.find((f) => f.value === dateFormat)?.label)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {DATE_FORMATS.map((format) => (
                    <SelectItem key={format.value} value={format.value}>
                      {localDateFormat(format.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {mapping.amount && !mapping.debit && !mapping.credit && (
              <div className="space-y-1">
                <Label htmlFor={`${id}-sign`}>{t("integrations.importWizard.negativeAmountsAre")}</Label>
                <Select value={amountSign} onValueChange={(v) => typeof v === "string" && setAmountSign(v as AmountSign)}>
                  <SelectTrigger id={`${id}-sign`} size="sm">
                    <SelectValue>
                      {amountSign === "negative_is_expense"
                        ? t("integrations.importWizard.moneyOutUsual")
                        : t("integrations.importWizard.moneyInCardStatements")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="negative_is_expense">{t("integrations.importWizard.moneyOutUsual")}</SelectItem>
                    <SelectItem value="positive_is_expense">{t("integrations.importWizard.moneyInCardStatements")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor={`${id}-currency`}>{t("integrations.importWizard.currency")}</Label>
              <Select value={currency} onValueChange={(v) => typeof v === "string" && setCurrency(v)}>
                <SelectTrigger id={`${id}-currency`} size="sm">
                  <SelectValue>
                    {currency === NONE ? t("integrations.importWizard.accountCurrencyCode", { code: account ? ` (${account.currency})` : "" }) : currency}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>
                    {t("integrations.importWizard.accountCurrency")}
                    {account ? ` (${account.currency})` : ""}
                  </SelectItem>
                  {[...new Set([workspace.baseCurrency, ...COMMON_CURRENCIES])].map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-category`}>{t("integrations.importWizard.fallbackCategory")}</Label>
              <Select value={categoryId} onValueChange={(v) => typeof v === "string" && setCategoryId(v)}>
                <SelectTrigger id={`${id}-category`} size="sm">
                  <SelectValue>
                    {categoryId === NONE
                      ? t("integrations.importWizard.leaveUncategorised")
                      : (categories.find((c) => c.id === categoryId)?.name ?? t("integrations.importWizard.category"))}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("integrations.importWizard.leaveUncategorised")}</SelectItem>
                  {categories
                    .filter((c) => !c.archived)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className={cn(c.parentId && "ps-3")}>{c.name}</span>
                        <span className="text-[11px] text-muted-foreground"> · {t(`settingsDetail.transactionKinds.${c.kind}`).toLowerCase()}</span>
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            {isBusiness && (
              <div className="space-y-1">
                <Label htmlFor={`${id}-project`}>{t("integrations.importWizard.project")}</Label>
                <Select value={projectId} onValueChange={(v) => typeof v === "string" && setProjectId(v)}>
                  <SelectTrigger id={`${id}-project`} size="sm">
                    <SelectValue>
                      {projectId === NONE
                        ? t("integrations.importWizard.noProject")
                        : (projects.find((p) => p.id === projectId)?.name ?? t("integrations.importWizard.project"))}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("integrations.importWizard.noProject")}</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor={`${id}-skip`}>{t("integrations.importWizard.skipFirstRows")}</Label>
              <Input
                id={`${id}-skip`}
                size="sm"
                inputMode="numeric"
                value={skipRows}
                onChange={(e) => setSkipRows(latinDigits(e.target.value).replace(/\D/g, ""))}
              />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">{t("integrations.importWizard.yourRulesStillRunWhenYou")}</p>
        </section>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive-foreground">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>
            <Trash2 className="size-3.5" /> {t("integrations.importWizard.cancelImport")}
          </Button>
          <Button size="sm" loading={saving} onClick={() => void preview()}>
            {t("integrations.importWizard.previewRows", { count: batch.totalRows.toLocaleString(latinDigitsLocale(numberLocale)) })}{" "}
            <ArrowRight className="size-3.5 rtl:rotate-180" />
          </Button>
        </div>
      </div>

      <section className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">{t("integrations.importWizard.firstRowsOfTheFile")}</h2>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr className="[&>th]:px-2.5 [&>th]:py-2 [&>th]:text-start [&>th]:align-bottom [&>th]:font-medium">
                <th className="w-10">{t("integrations.importWizard.row")}</th>
                {headers.map((header) => {
                  const field = fieldFor(header);
                  return (
                    <th key={header} className="min-w-24 whitespace-nowrap">
                      {field && <span className="mb-1 block w-fit rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">{t(field.label)}</span>}
                      {header}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sample.slice(0, 12).map((row) => (
                <tr key={row.rowNumber} className="[&>td]:px-2.5 [&>td]:py-1.5">
                  <td className="tabular-nums text-muted-foreground">{row.rowNumber}</td>
                  {headers.map((header) => (
                    <td key={header} className={cn("max-w-48 truncate whitespace-nowrap", fieldFor(header) ? "text-foreground" : "text-muted-foreground")}>
                      {row.raw[header]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={t("integrations.importWizard.cancelThisImport")}
        description={t("integrations.importWizard.nothingFromItHasBeenSaved")}
        confirmLabel={t("integrations.importWizard.cancelImport")}
        onConfirm={() => void cancel()}
      />
    </div>
  );
}

// ----------------------------------------------------------------- preview

function RowsTable({
  rows,
  status,
  included,
  onToggle,
  onOpenTransaction,
}: {
  rows: ImportRow[];
  status: ImportRowStatus;
  included: Set<string>;
  onToggle: (id: string) => void;
  onOpenTransaction: (id: string) => void;
}) {
  const { t } = useLocale();
  const { money, dateLocale } = useApp();
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
            {status === "duplicate" && <th className="w-10">{t("integrations.importWizard.import")}</th>}
            <th className="w-12">{t("integrations.importWizard.row")}</th>
            <th className="hidden w-28 sm:table-cell">{t("integrations.importWizard.date")}</th>
            <th>{t("integrations.importWizard.description")}</th>
            <th className="w-32 text-end!">{t("integrations.importWizard.amount")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => {
            const n = row.normalized;
            const label = n?.merchant ?? n?.description ?? Object.values(row.raw).filter(Boolean).slice(0, 3).join(" · ");
            const linked = row.transactionId ?? row.duplicateOfId;
            return (
              <tr key={row.id} className="align-top [&>td]:px-3 [&>td]:py-2">
                {status === "duplicate" && (
                  <td>
                    <Checkbox
                      checked={included.has(row.id)}
                      onCheckedChange={() => onToggle(row.id)}
                      aria-label={t("integrations.importWizard.importRowAnyway", { row: row.rowNumber })}
                    />
                  </td>
                )}
                <td className="text-xs tabular-nums text-muted-foreground">{row.rowNumber}</td>
                <td className="hidden text-xs tabular-nums text-muted-foreground sm:table-cell">{n?.date ? formatDay(n.date, "medium", dateLocale) : "—"}</td>
                <td className="max-w-0">
                  <p className="text-xs tabular-nums text-muted-foreground sm:hidden">{n?.date ? formatDay(n.date, "medium", dateLocale) : ""}</p>
                  <p className="truncate font-medium">{label || "—"}</p>
                  {n?.merchant && n.description && <p className="truncate text-xs text-muted-foreground">{n.description}</p>}
                  {(row.error || n?.categoryHint || n?.reference) && (
                    <p className={cn("text-xs break-words", row.status === "invalid" ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                      {row.error ??
                        [
                          n?.reference && t("integrations.importWizard.referenceValue", { ref: n.reference }),
                          n?.categoryHint &&
                            t("integrations.importWizard.categoryMatch", {
                              category: n.categoryHint,
                              match: n.categoryId ? "" : t("integrations.importWizard.noMatch"),
                            }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                    </p>
                  )}
                  {linked && (
                    <button
                      type="button"
                      onClick={() => onOpenTransaction(linked)}
                      className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      {row.transactionId ? t("integrations.importWizard.openTheTransaction") : t("integrations.importWizard.openTheMatchingTransaction")}
                    </button>
                  )}
                </td>
                <td className="text-end">
                  {n ? (
                    <span className={cn("font-medium tabular-nums", n.direction === "in" && "text-money-in")}>
                      {money(n.signedAmount, n.currency, { signed: n.direction === "in" })}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PreviewStep({
  detail,
  onBack,
  onCancelled,
  onCommitted,
}: {
  detail: ImportDetail;
  onBack: () => void;
  onCancelled: () => void;
  onCommitted: (result: ImportCommitResult) => void;
}) {
  const { t } = useLocale();
  const { locale } = useApp();
  const { batch, counts } = detail;
  const [tab, setTab] = useState<ImportRowStatus>(counts.valid ? "valid" : counts.duplicate ? "duplicate" : "invalid");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ImportRowsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const [committing, setCommitting] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [openTransaction, setOpenTransaction] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    clientApi<ImportRowsPage>(`/imports/${batch.id}/rows`, { query: { status: tab, page, pageSize: 50 } })
      .then((data) => !cancelled && setRows(data))
      .catch((error) => !cancelled && toast.error(errorMessage(error)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [batch.id, tab, page]);

  const toggle = (id: string) =>
    setIncluded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const total = counts.valid + included.size;

  const commit = async () => {
    setCommitting(true);
    try {
      const result = await clientApi<ImportCommitResult>(`/imports/${batch.id}/commit`, { method: "POST", body: { includeDuplicates: [...included] } });
      if (result.queued)
        toast.info(t("integrations.importWizard.importingInTheBackground"), { description: t("integrations.importWizard.youCanLeaveThisPageThe") });
      else toast.success(t("integrations.importWizard.transactionsImportedCount", { count: result.summary?.imported ?? 0 }));
      onCommitted(result);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setCommitting(false);
    }
  };

  const cancel = async () => {
    try {
      await clientApi(`/imports/${batch.id}`, { method: "DELETE" });
      toast.success(t("integrations.importWizard.importCancelled"));
      onCancelled();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const tabs = ROW_TABS.filter((t) => t.value !== "imported" || counts.imported > 0);

  return (
    <div className="space-y-4">
      {batch.status === "failed" && (
        <p className="flex items-start gap-2 rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive-foreground">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {batch.error ?? t("integrations.importWizard.theLastAttemptImportedNothing")} {t("integrations.importWizard.checkTheInvalidTabFixThe")}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <p className="text-sm">
          <span className="font-semibold tabular-nums">{counts.valid.toLocaleString(latinDigitsLocale(locale))}</span>{" "}
          {t("integrations.importWizard.readyToImportInto")}{" "}
          <span className="font-medium">{batch.accountName ?? t("integrations.importWizard.theAccount")}</span>
          {counts.duplicate > 0 && (
            <>
              {" "}
              · <span className="tabular-nums">{counts.duplicate.toLocaleString(latinDigitsLocale(locale))}</span>{" "}
              {t("integrations.importWizard.lookLikeTransactionsYouAlreadyHave")}
            </>
          )}
          {counts.invalid > 0 && (
            <>
              {" "}
              · <span className="tabular-nums text-red-600 dark:text-red-400">{counts.invalid.toLocaleString(latinDigitsLocale(locale))}</span>{" "}
              {t("integrations.importWizard.cannotBeRead")}
            </>
          )}
        </p>
        <p className="text-xs text-muted-foreground">{t("integrations.importWizard.rulesRunAsTheyImportEverything")}</p>
      </div>

      <div role="tablist" aria-label={t("integrations.importWizard.rowsDetail")} className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/50 p-1">
        {tabs.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={tab === option.value}
            onClick={() => {
              setTab(option.value);
              setPage(1);
            }}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors",
              tab === option.value ? "bg-background font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(option.label)}
            <span className="tabular-nums text-muted-foreground">{counts[option.value].toLocaleString(latinDigitsLocale(locale))}</span>
          </button>
        ))}
      </div>

      {tab === "duplicate" && counts.duplicate > 0 && (
        <p className="text-xs text-muted-foreground">{t("integrations.importWizard.rowsAlreadyImportedFromThisFile")}</p>
      )}

      {loading && !rows ? (
        <div className="space-y-2">
          {["a", "b", "c", "d", "e"].map((key) => (
            <Skeleton key={key} className="h-10 rounded-lg" />
          ))}
        </div>
      ) : rows && rows.items.length === 0 ? (
        <EmptyNote>{tab === "valid" ? t("integrations.importWizard.noRowsAreReadyCheckThe") : t("integrations.importWizard.noRowsHere")}</EmptyNote>
      ) : rows ? (
        <div className={cn("space-y-3 transition-opacity", loading && "opacity-70")}>
          <RowsTable rows={rows.items} status={tab} included={included} onToggle={toggle} onOpenTransaction={setOpenTransaction} />
          <Pager page={rows.page} pageSize={rows.pageSize} total={rows.total} onPage={setPage} />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onBack}>
            <ArrowLeft className="size-3.5 rtl:rotate-180" /> {t("integrations.importWizard.backToMapping")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>
            <Trash2 className="size-3.5" /> {t("integrations.importWizard.cancel")}
          </Button>
        </div>
        <Button size="sm" loading={committing} disabled={total === 0} onClick={() => void commit()}>
          <Upload className="size-3.5" /> {t("integrations.importWizard.importTransactions", { count: total.toLocaleString(latinDigitsLocale(locale)) })}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={t("integrations.importWizard.cancelThisImport")}
        description={t("integrations.importWizard.nothingFromItHasBeenSavedDetail")}
        confirmLabel={t("integrations.importWizard.cancelImport")}
        onConfirm={() => void cancel()}
      />
      <TransactionDetailDrawer id={openTransaction} onClose={() => setOpenTransaction(null)} />
    </div>
  );
}

// -------------------------------------------------------------------- done

function DoneStep({
  detail,
  summary,
  onReload,
  onStartOver,
}: {
  detail: ImportDetail;
  summary: ImportCommitResult["summary"];
  onReload: () => Promise<void>;
  onStartOver: () => void;
}) {
  const { t, locale: uiLocale } = useLocale();
  const { locale, dateLocale } = useApp();
  const router = useRouter();
  const { batch, counts } = detail;
  const [confirmRevert, setConfirmRevert] = useState(false);
  const [reverting, setReverting] = useState(false);
  const [rows, setRows] = useState<ImportRowsPage | null>(null);
  const [page, setPage] = useState(1);
  const [openTransaction, setOpenTransaction] = useState<string | null>(null);

  useEffect(() => {
    if (batch.status !== "completed" || counts.imported === 0) return;
    clientApi<ImportRowsPage>(`/imports/${batch.id}/rows`, { query: { status: "imported", page, pageSize: 25 } })
      .then(setRows)
      .catch(() => setRows(null));
  }, [batch.id, batch.status, counts.imported, page]);

  const revert = async () => {
    setReverting(true);
    try {
      const result = await clientApi<{ voided: number }>(`/imports/${batch.id}`, { method: "DELETE", query: { revert: true } });
      toast.success(t("integrations.importWizard.revertedCount", { count: result.voided }));
      setConfirmRevert(false);
      await onReload();
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setReverting(false);
    }
  };

  if (batch.status === "importing") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-6 py-12 text-center">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
        <p className="text-sm font-medium">
          {t("integrations.importWizard.importingRows", { count: batch.validRows.toLocaleString(latinDigitsLocale(locale)) })}
        </p>
        <p className="max-w-md text-xs text-muted-foreground">{t("integrations.importWizard.largeFilesImportInTheBackground")}</p>
      </div>
    );
  }

  const cancelled = batch.status === "cancelled";
  const stats = [
    { label: t("integrations.importWizard.imported"), value: summary?.imported ?? counts.imported, tone: "good" as const },
    { label: t("integrations.importWizard.savedAsDrafts"), value: summary?.drafts ?? null },
    { label: t("integrations.importWizard.alreadyInYourBooks"), value: summary?.duplicates ?? counts.duplicate },
    { label: t("integrations.importWizard.skipped"), value: summary?.skipped ?? counts.skipped },
    { label: t("integrations.importWizard.couldNotImport"), value: summary?.failed ?? counts.invalid, tone: "danger" as const },
  ].filter((stat) => stat.value !== null);

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-4",
          cancelled ? "border-border bg-muted/40" : "border-emerald-500/30 bg-emerald-500/5",
        )}
      >
        <div className="flex items-start gap-3">
          {cancelled ? <Undo2 className="mt-0.5 size-5 text-muted-foreground" /> : <Check className="mt-0.5 size-5 text-emerald-600 dark:text-emerald-400" />}
          <div>
            <p className="font-medium">
              {cancelled
                ? batch.error && ["Reverted", t("integrations.importWizard.reverted")].some((word) => batch.error?.startsWith(word))
                  ? t("integrations.importWizard.thisImportWasReverted")
                  : t("integrations.importWizard.thisImportWasCancelled")
                : t("integrations.importWizard.importComplete")}
            </p>
            <p className="text-xs text-muted-foreground">
              {cancelled
                ? (batch.error ?? t("integrations.importWizard.nothingFromItIsInYour"))
                : `${fromTo(batch.filename, batch.accountName ?? t("integrations.importWizard.theAccount"), uiLocale)}${batch.completedAt ? ` · ${timeAgo(batch.completedAt, dateLocale)}` : ""}`}
            </p>
          </div>
        </div>
        <StatusBadge status={batch.status === "completed" ? "succeeded" : "cancelled"} label={t(`integrations.importWizard.batchStatus.${batch.status}`)} />
      </div>

      {!cancelled && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-lg border border-border px-3 py-2">
              <div
                className={cn(
                  "text-lg font-semibold tabular-nums",
                  stat.tone === "good" && (stat.value ?? 0) > 0 && "text-emerald-600 dark:text-emerald-400",
                  stat.tone === "danger" && (stat.value ?? 0) > 0 && "text-red-600 dark:text-red-400",
                )}
              >
                {(stat.value ?? 0).toLocaleString(latinDigitsLocale(locale))}
              </div>
              <div className="text-[11px] text-muted-foreground">{stat.label}</div>
            </div>
          ))}
        </div>
      )}

      {rows && rows.items.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">{t("integrations.importWizard.importedRows")}</h2>
          <RowsTable rows={rows.items} status="imported" included={new Set()} onToggle={() => undefined} onOpenTransaction={setOpenTransaction} />
          <Pager page={rows.page} pageSize={rows.pageSize} total={rows.total} onPage={setPage} />
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {batch.accountId && !cancelled && (
            <Button size="sm" variant="outline" render={<Link href={`/accounts/${batch.accountId}`} />}>
              {t("integrations.importWizard.open")} {batch.accountName ?? t("integrations.importWizard.theAccount")}
            </Button>
          )}
          {batch.status === "completed" && counts.imported > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setConfirmRevert(true)}>
              <RotateCcw className="size-3.5" /> {t("integrations.importWizard.revertImport")}
            </Button>
          )}
        </div>
        <Button size="sm" onClick={onStartOver}>
          <Upload className="size-3.5" /> {t("integrations.importWizard.importAnotherFile")}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmRevert}
        onOpenChange={setConfirmRevert}
        title={t("integrations.importWizard.revertThisImport")}
        description={t("integrations.importWizard.revertDescription", { count: counts.imported.toLocaleString(latinDigitsLocale(locale)) })}
        confirmLabel={t("integrations.importWizard.revertImport")}
        busy={reverting}
        onConfirm={() => void revert()}
      />
      <TransactionDetailDrawer id={openTransaction} onClose={() => setOpenTransaction(null)} />
    </div>
  );
}

/** The latest imports, to resume or review. */
export function RecentImports({ batches }: { batches: ImportBatch[] }) {
  const { t } = useLocale();
  const { locale, dateLocale } = useApp();
  if (!batches.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("integrations.importWizard.recentImports")}</h2>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
              <th>{t("integrations.importWizard.file")}</th>
              <th className="hidden md:table-cell">{t("integrations.importWizard.account")}</th>
              <th>{t("integrations.importWizard.status")}</th>
              <th className="text-end!">{t("integrations.importWizard.rowsDetail")}</th>
              <th className="hidden text-end! sm:table-cell">{t("integrations.importWizard.imported")}</th>
              <th className="hidden md:table-cell">{t("integrations.importWizard.uploaded")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {batches.map((batch) => (
              <tr key={batch.id} className="transition-colors hover:bg-accent/40 [&>td]:px-3 [&>td]:py-2">
                <td className="max-w-0">
                  <Link href={`/integrations/import/${batch.id}`} className="flex min-w-0 items-center gap-1.5 font-medium hover:underline">
                    <FileSpreadsheet className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{batch.filename}</span>
                  </Link>
                </td>
                <td className="hidden max-w-40 truncate text-xs text-muted-foreground md:table-cell">{batch.accountName ?? "—"}</td>
                <td>
                  <StatusBadge
                    status={
                      batch.status === "completed"
                        ? "succeeded"
                        : batch.status === "importing"
                          ? "running"
                          : batch.status === "cancelled"
                            ? "cancelled"
                            : batch.status === "failed"
                              ? "failed"
                              : "draft"
                    }
                    label={
                      batch.status === "uploaded" || batch.status === "mapped"
                        ? t("integrations.importWizard.needsMapping")
                        : batch.status === "previewed"
                          ? t("integrations.importWizard.readyToImport")
                          : t(`integrations.importWizard.batchStatus.${batch.status}`)
                    }
                  />
                </td>
                <td className="text-end text-xs tabular-nums">{batch.totalRows.toLocaleString(latinDigitsLocale(locale))}</td>
                <td className="hidden text-end text-xs tabular-nums sm:table-cell">{batch.importedRows.toLocaleString(latinDigitsLocale(locale))}</td>
                <td className="hidden text-xs text-muted-foreground md:table-cell">{timeAgo(batch.createdAt, dateLocale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
