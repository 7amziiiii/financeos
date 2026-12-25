"use client";

import type { StorageConfigInput, StorageConfigView, StorageProvider, StorageTestResult } from "@financeos/core";
import { r2AccountId } from "@financeos/core";
import {
  Check,
  ChevronDown,
  CircleAlert,
  Cloud,
  CloudUpload,
  Copy,
  ExternalLink,
  FlaskConical,
  HardDrive,
  KeyRound,
  Loader2,
  RotateCcw,
  Save,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Section } from "@/components/app/blocks";
import { OptionSelect } from "@/components/planning/shared";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { clientApi, errorMessage } from "@/lib/api/client";
import { ApiError } from "@/lib/api/shared";
import { cn } from "@/lib/cn";
import { formatBytes, timeAgo } from "@/lib/format";
import { formatNumber } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { isolateLtr } from "./isolate-ltr";

type Form = {
  provider: StorageProvider;
  accountId: string;
  jurisdiction: "default" | "eu";
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  prefix: string;
};

type Translate = ReturnType<typeof useLocale>["t"];

const jurisdictionOptions = (t: Translate) => [
  { value: "default", label: t("adminUi.storage.jurisdictions.default") },
  { value: "eu", label: t("adminUi.storage.jurisdictions.eu") },
];

function formFor(view: StorageConfigView): Form {
  const saved = view.saved;
  return {
    provider: saved?.provider ?? "r2",
    accountId: saved?.accountId ?? "",
    jurisdiction: saved?.jurisdiction ?? "default",
    endpoint: saved?.endpoint ?? "",
    region: saved?.region ?? "us-east-1",
    bucket: saved?.bucket ?? "",
    accessKeyId: saved?.accessKeyId ?? "",
    secretAccessKey: "",
    forcePathStyle: saved?.forcePathStyle ?? false,
    prefix: saved?.prefix ?? "",
  };
}

function toInput(form: Form): StorageConfigInput {
  const common = {
    bucket: form.bucket.trim(),
    accessKeyId: form.accessKeyId.trim(),
    ...(form.secretAccessKey.trim() ? { secretAccessKey: form.secretAccessKey.trim() } : {}),
    prefix: form.prefix.trim() || null,
  };
  return form.provider === "r2"
    ? { provider: "r2", accountId: form.accountId.trim(), jurisdiction: form.jurisdiction, ...common }
    : { provider: "s3", endpoint: form.endpoint.trim() || null, region: form.region.trim() || "us-east-1", forcePathStyle: form.forcePathStyle, ...common };
}

/**
 * Admin → Storage: move receipts, screenshots and statements off the server's
 * disk into Cloudflare R2 (or any S3-compatible bucket). Test, save, then copy
 * the files already uploaded across in the background.
 */
export function StorageSettings({ view }: { view: StorageConfigView }) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const id = useId();
  const [form, setForm] = useState<Form>(() => formFor(view));
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [result, setResult] = useState<StorageTestResult | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(!view.saved);
  const [showAdvanced, setShowAdvanced] = useState(Boolean(view.saved?.prefix));
  const set = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setResult(null);
  };

  // While a copy runs, keep the counts moving.
  const copyRunning = view.copy?.status === "queued" || view.copy?.status === "running";
  useEffect(() => {
    if (!copyRunning) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [copyRunning, router]);

  const savedSecret =
    view.saved && view.saved.provider === form.provider && view.saved.accessKeyId === form.accessKeyId.trim() ? view.saved.secretAccessKey : null;
  const ready =
    form.bucket.trim().length >= 3 &&
    form.accessKeyId.trim().length > 0 &&
    (form.secretAccessKey.trim().length > 0 || Boolean(savedSecret?.set)) &&
    (form.provider === "s3" || form.accountId.trim().length > 0);

  const test = async () => {
    setTesting(true);
    try {
      const outcome = await clientApi<StorageTestResult>("/admin/storage/test", { method: "POST", body: { draft: toInput(form) } });
      setResult(outcome);
      if (outcome.ok) toast.success(outcome.message);
      else toast.error(outcome.message);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await clientApi<StorageConfigView>("/admin/storage", { method: "PUT", body: toInput(form) });
      toast.success(t("adminUi.storage.savedToast"));
      setForm((f) => ({ ...f, secretAccessKey: "" }));
      setResult(null);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.code === "storage_test_failed" && error.body?.issues) setResult(error.body.issues as unknown as StorageTestResult);
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    setCopying(true);
    try {
      await clientApi("/admin/storage/copy", { method: "POST" });
      toast.success(t("adminUi.storage.copyToast"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setCopying(false);
    }
  };

  const adminFiles = view.files.find((f) => f.backend === "admin")?.count ?? 0;
  const reset = async () => {
    try {
      await clientApi("/admin/storage", { method: "DELETE", query: { force: adminFiles > 0 ? "true" : undefined } });
      toast.success(t("adminUi.storage.resetToast"));
      setResetOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <ActiveStatus view={view} />

      <Section title={t("adminUi.storage.filesTitle")} hint={t("adminUi.storage.filesHint")}>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {view.files.map((row) => (
            <li key={row.backend} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg",
                  row.backend === "local" ? "bg-muted text-muted-foreground" : "bg-sky-500/10 text-sky-600 dark:text-sky-400",
                )}
              >
                {row.backend === "local" ? <HardDrive className="size-4" aria-hidden /> : <Cloud className="size-4" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {row.label}
                  {row.active && (
                    <span className="rounded-full bg-emerald-500/10 px-1.5 py-px text-[11px] font-normal text-emerald-700 dark:text-emerald-400">
                      {t("adminUi.storage.newUploads")}
                    </span>
                  )}
                  {!row.readable && row.count > 0 && (
                    <span className="rounded-full bg-red-500/10 px-1.5 py-px text-[11px] font-normal text-red-700 dark:text-red-400">
                      {t("adminUi.storage.cantOpen")}
                    </span>
                  )}
                </p>
                <p dir="ltr" className="truncate text-start font-mono text-xs rtl:text-right text-muted-foreground">
                  {row.location}
                </p>
              </div>
              <p className="text-sm tabular-nums">
                {t(row.count === 1 ? "adminUi.storage.fileOne" : "adminUi.storage.fileMany", { count: n(row.count) })}{" "}
                <span className="text-muted-foreground">
                  · <bdi>{formatBytes(row.bytes)}</bdi>
                </span>
              </p>
            </li>
          ))}
        </ul>
        {view.elsewhere > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 px-3 py-2.5">
            <p className="min-w-0 flex-1 text-sm">
              {t(view.elsewhere === 1 ? "adminUi.storage.elsewhereOne" : "adminUi.storage.elsewhereMany", {
                count: n(view.elsewhere),
                label: view.active.label,
              })}
            </p>
            <Button size="sm" variant="outline" onClick={copy} loading={copying} disabled={copyRunning || Boolean(view.problem)}>
              <Copy aria-hidden /> {t("adminUi.storage.copyTo", { label: view.active.label })}
            </Button>
          </div>
        )}
        {view.copy && <CopyStatus copy={view.copy} />}
      </Section>

      <Section title={t("adminUi.storage.cloudTitle")} hint={t("adminUi.storage.cloudHint")}>
        <div className="grid gap-2 sm:grid-cols-2">
          <ProviderCard
            selected={form.provider === "r2"}
            onSelect={() => set({ provider: "r2" })}
            title="Cloudflare R2"
            detail={t("adminUi.storage.r2Detail")}
          />
          <ProviderCard
            selected={form.provider === "s3"}
            onSelect={() => set({ provider: "s3" })}
            title={t("adminUi.storage.otherS3")}
            detail={t("adminUi.storage.otherS3Detail")}
          />
        </div>

        {form.provider === "r2" && (
          <div className="rounded-xl border border-border bg-muted/30">
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-sm font-medium"
              aria-expanded={showHelp}
            >
              {t("adminUi.storage.helpToggle")}
              <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", showHelp && "rotate-180")} aria-hidden />
            </button>
            {showHelp && (
              <ol className="list-decimal space-y-1 px-3 pb-3 ps-8 text-sm text-muted-foreground">
                <li>{t("adminUi.storage.helpDashboard")}</li>
                <li>{t("adminUi.storage.helpToken")}</li>
                <li>{t("adminUi.storage.helpKeys")}</li>
                <li>{t("adminUi.storage.helpAccount")}</li>
                <li>
                  <a
                    href="https://developers.cloudflare.com/r2/api/tokens/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
                  >
                    {t("adminUi.storage.helpGuide")} <ExternalLink className="size-3" aria-hidden />
                  </a>
                </li>
              </ol>
            )}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          {form.provider === "r2" ? (
            <>
              <Field id={`${id}-account`} label={t("adminUi.storage.accountId")}>
                <Input
                  id={`${id}-account`}
                  value={form.accountId}
                  onChange={(e) => set({ accountId: e.target.value })}
                  onBlur={() => form.accountId && set({ accountId: r2AccountId(form.accountId) })}
                  placeholder={t("adminUi.storage.accountPlaceholder")}
                  autoComplete="off"
                  dir="ltr"
                  className="font-mono"
                />
              </Field>
              <Field id={`${id}-jurisdiction`} label={t("adminUi.storage.dataLocation")}>
                <OptionSelect
                  id={`${id}-jurisdiction`}
                  value={form.jurisdiction}
                  onChange={(v) => set({ jurisdiction: v as Form["jurisdiction"] })}
                  options={jurisdictionOptions(t)}
                  placeholder={t("adminUi.storage.automatic")}
                />
              </Field>
            </>
          ) : (
            <>
              <Field id={`${id}-endpoint`} label={t("adminUi.storage.endpointUrl")} hint={t("adminUi.storage.endpointHint")}>
                <Input
                  id={`${id}-endpoint`}
                  dir="ltr"
                  value={form.endpoint}
                  onChange={(e) => set({ endpoint: e.target.value })}
                  placeholder="https://s3.us-west-004.backblazeb2.com"
                  inputMode="url"
                  autoComplete="off"
                />
              </Field>
              <Field id={`${id}-region`} label={t("adminUi.storage.region")}>
                <Input
                  id={`${id}-region`}
                  dir="ltr"
                  value={form.region}
                  onChange={(e) => set({ region: e.target.value })}
                  placeholder="us-east-1"
                  autoComplete="off"
                />
              </Field>
            </>
          )}
          <Field id={`${id}-bucket`} label={t("adminUi.storage.bucket")}>
            <Input
              id={`${id}-bucket`}
              dir="ltr"
              value={form.bucket}
              onChange={(e) => set({ bucket: e.target.value.toLowerCase() })}
              placeholder="financeos-files"
              autoComplete="off"
              className="font-mono"
            />
          </Field>
          <Field id={`${id}-key`} label={t("adminUi.storage.accessKeyId")}>
            <Input
              id={`${id}-key`}
              dir="ltr"
              value={form.accessKeyId}
              onChange={(e) => set({ accessKeyId: e.target.value })}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
            />
          </Field>
          <Field
            id={`${id}-secret`}
            label={t("adminUi.storage.secretKey")}
            hint={savedSecret?.set ? t("adminUi.storage.secretStored") : t("adminUi.storage.secretNever")}
            className="md:col-span-2"
          >
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 start-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id={`${id}-secret`}
                type="password"
                dir="ltr"
                autoComplete="new-password"
                className="[&_input]:ps-8"
                value={form.secretAccessKey}
                onChange={(e) => set({ secretAccessKey: e.target.value })}
                placeholder={savedSecret?.set ? t("adminUi.storage.secretSaved", { masked: savedSecret.masked ?? "" }) : t("adminUi.storage.secretPaste")}
              />
            </div>
          </Field>
          {form.provider === "s3" && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 md:col-span-2">
              <div>
                <Label htmlFor={`${id}-path`}>{t("adminUi.storage.pathStyle")}</Label>
                <p className="text-xs text-muted-foreground">{t("adminUi.storage.pathStyleHint")}</p>
              </div>
              <Switch id={`${id}-path`} checked={form.forcePathStyle} onCheckedChange={(v) => set({ forcePathStyle: v })} />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 self-start text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={cn("size-3.5 transition-transform", showAdvanced && "rotate-180")} aria-hidden /> {t("adminUi.storage.folderToggle")}
        </button>
        {showAdvanced && (
          <Field id={`${id}-prefix`} label={t("adminUi.storage.folder")} hint={t("adminUi.storage.folderHint")}>
            <Input
              id={`${id}-prefix`}
              dir="ltr"
              value={form.prefix}
              onChange={(e) => set({ prefix: e.target.value })}
              placeholder="financeos/production"
              autoComplete="off"
              className="font-mono"
            />
          </Field>
        )}

        {result && <TestResult result={result} />}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">{t("adminUi.storage.saveNote")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={test} loading={testing} disabled={!ready || saving}>
              <FlaskConical aria-hidden /> {t("adminUi.storage.testConnection")}
            </Button>
            <Button size="sm" onClick={save} loading={saving} disabled={!ready || testing}>
              <Save aria-hidden /> {t("adminUi.storage.saveAndUse")}
            </Button>
          </div>
        </div>
      </Section>

      {view.source === "admin" && (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setResetOpen(true)}>
            <RotateCcw aria-hidden /> {t("adminUi.storage.resetButton")}
          </Button>
        </div>
      )}

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("adminUi.storage.resetTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("adminUi.storage.resetNew", {
                label: locale === "en" ? view.env.label.toLowerCase() : view.env.label,
                location: isolateLtr(view.env.location),
              })}
              {adminFiles > 0 ? (
                <>
                  {" "}
                  <span className="font-medium text-foreground">
                    {t(adminFiles === 1 ? "adminUi.storage.resetOnlyOne" : "adminUi.storage.resetOnlyMany", { count: n(adminFiles) })}
                  </span>{" "}
                  {t("adminUi.storage.resetKeepFiles")}
                </>
              ) : (
                ` ${t("adminUi.storage.resetNone")}`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{t("adminUi.common.cancel")}</AlertDialogClose>
            <Button variant="destructive" onClick={reset}>
              {t("adminUi.storage.resetRemove")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  );
}

function ActiveStatus({ view }: { view: StorageConfigView }) {
  const { t, locale } = useLocale();
  const source =
    view.source === "admin"
      ? [
          t("adminUi.storage.savedHere"),
          view.updatedBy ? t("adminUi.storage.savedBy", { user: view.updatedBy }) : null,
          view.updatedAt ? timeAgo(view.updatedAt, locale) : null,
        ]
          .filter(Boolean)
          .join(" ")
      : t("adminUi.aiProvider.fromEnv");
  return (
    <div className={cn("rounded-xl border p-4", view.problem ? "border-red-500/40 bg-red-500/5" : "border-border bg-card")}>
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            view.active.backend === "local" ? "bg-muted text-muted-foreground" : "bg-sky-500/10 text-sky-600 dark:text-sky-400",
          )}
        >
          {view.active.backend === "local" ? <HardDrive className="size-4" aria-hidden /> : <CloudUpload className="size-4" aria-hidden />}
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t("adminUi.storage.newUploadsTo", { source })}</p>
          <p className="font-semibold">{view.active.label}</p>
          <p dir="ltr" className="truncate text-start font-mono text-xs rtl:text-right text-muted-foreground">
            {view.active.location}
          </p>
        </div>
      </div>
      {view.problem && (
        <p className="mt-3 flex items-start gap-2 text-sm text-red-700 dark:text-red-400">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("adminUi.storage.uploadsFailing", { problem: view.problem })}
        </p>
      )}
      {!view.problem && view.active.backend === "local" && (
        <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("adminUi.storage.localDisk")}
        </p>
      )}
    </div>
  );
}

function CopyStatus({ copy }: { copy: NonNullable<StorageConfigView["copy"]> }) {
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const running = copy.status === "queued" || copy.status === "running";
  const failed = copy.status === "failed" || copy.status === "dead";
  return (
    <p className={cn("flex items-start gap-2 text-xs", failed ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}>
      {running ? (
        <Loader2 className="mt-px size-3.5 shrink-0 animate-spin" aria-hidden />
      ) : failed ? (
        <X className="mt-px size-3.5 shrink-0" aria-hidden />
      ) : (
        <Check className="mt-px size-3.5 shrink-0 text-emerald-600" aria-hidden />
      )}
      <span>
        {running ? t("adminUi.storage.copyRunning") : failed ? t("adminUi.storage.copyFailed") : t("adminUi.storage.copyFinished")} ·{" "}
        {t("adminUi.storage.copied", { count: n(copy.copied) })}
        {copy.failed > 0 && `${locale === "en" ? ", " : "، "}${t("adminUi.storage.copyCouldNot", { count: n(copy.failed) })}`} ·{" "}
        {timeAgo(copy.updatedAt, locale)}
        {copy.error && <span className="block">{copy.error}</span>}
      </span>
    </p>
  );
}

function ProviderCard({ selected, onSelect, title, detail }: { selected: boolean; onSelect: () => void; title: string; detail: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex min-w-0 flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-start transition-colors",
        selected ? "border-foreground bg-accent ring-1 ring-foreground" : "border-border bg-card hover:bg-accent/50",
      )}
    >
      <span className="font-medium text-sm">{title}</span>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </button>
  );
}

function Field({ id, label, hint, className, children }: { id: string; label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function TestResult({ result }: { result: StorageTestResult }) {
  const { t, locale } = useLocale();
  const nameLabel = (name: string) =>
    name === "write"
      ? t("adminUi.storage.saveFile")
      : name === "read"
        ? t("adminUi.storage.openFile")
        : name === "delete"
          ? t("adminUi.storage.deleteFile")
          : name;
  return (
    <div className={cn("rounded-xl border p-3 text-sm", result.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5")}>
      <p className="font-medium">
        {result.ok ? t("adminUi.storage.works") : t("adminUi.storage.didntWork")} ·{" "}
        <span className="font-normal text-muted-foreground tabular-nums">
          {t("adminUi.common.seconds", {
            seconds: formatNumber(result.latencyMs / 1000, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
          })}
        </span>
      </p>
      <ul className="mt-1.5 space-y-1">
        {result.checks.map((check) => (
          <li key={check.name} className="flex items-start gap-2 text-xs">
            {check.ok ? (
              <Check className="mt-px size-3.5 shrink-0 text-emerald-600" aria-hidden />
            ) : (
              <X className="mt-px size-3.5 shrink-0 text-red-600" aria-hidden />
            )}
            <span>
              <span className="font-medium">{nameLabel(check.name)}</span> — {check.message}
            </span>
          </li>
        ))}
        {!result.checks.length && <li className="text-xs">{result.message}</li>}
      </ul>
    </div>
  );
}
