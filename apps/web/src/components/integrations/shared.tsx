"use client";

import { latinDigitsLocale } from "@financeos/core";
import {
  Banknote,
  BookOpen,
  BookOpenCheck,
  Check,
  Citrus,
  Copy,
  CreditCard,
  FileSpreadsheet,
  Globe,
  Kanban,
  Landmark,
  type LucideIcon,
  Plug,
  ShoppingBag,
  Smartphone,
  Users,
  Wallet,
  Webhook,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { TONE, type Tone } from "@/components/app/blocks";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ConnectionHealth, ConnectorCategory, SyncTrigger } from "@/lib/api/types/integrations";
import { cn } from "@/lib/cn";
import { getDirection, isolateText, type Locale, type MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";

/** Catalog `icon` names (lucide) to components. Unknown names fall back to a plug. */
const PROVIDER_ICONS: Record<string, LucideIcon> = {
  landmark: Landmark,
  "credit-card": CreditCard,
  plug: Plug,
  webhook: Webhook,
  wallet: Wallet,
  globe: Globe,
  banknote: Banknote,
  citrus: Citrus,
  "shopping-bag": ShoppingBag,
  smartphone: Smartphone,
  "book-open": BookOpen,
  "book-open-check": BookOpenCheck,
  users: Users,
  kanban: Kanban,
  "file-spreadsheet": FileSpreadsheet,
};

export function providerIcon(name: string | null | undefined): LucideIcon {
  return (name && PROVIDER_ICONS[name]) || Plug;
}

const CATEGORY_TONE: Record<ConnectorCategory, string> = {
  payments: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
  banking: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
  accounting: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  crm: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  projects: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
  ecommerce: "bg-pink-500/15 text-pink-600 dark:text-pink-300",
  custom: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300",
};

export const CATEGORY_LABEL: Record<ConnectorCategory, MessageKey> = {
  payments: "integrations.shared.payments",
  banking: "integrations.shared.banksWallets",
  accounting: "integrations.shared.accounting",
  crm: "integrations.shared.crm",
  projects: "integrations.shared.projects",
  ecommerce: "integrations.shared.eCommerce",
  custom: "integrations.shared.yourOwnApps",
};

export const CATEGORY_ORDER: ConnectorCategory[] = ["banking", "payments", "ecommerce", "accounting", "crm", "projects", "custom"];

/** The tone-tinted icon tile for a provider. */
export function ProviderTile({ icon, category, size = "md" }: { icon: string; category: ConnectorCategory; size?: "sm" | "md" | "lg" }) {
  const Icon = providerIcon(icon);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg",
        size === "sm" ? "size-7" : size === "lg" ? "size-11 rounded-xl" : "size-9",
        CATEGORY_TONE[category] ?? CATEGORY_TONE.custom,
      )}
    >
      <Icon className={size === "sm" ? "size-3.5" : size === "lg" ? "size-5" : "size-4"} />
    </span>
  );
}

const HEALTH: Record<ConnectionHealth, { label: MessageKey; tone: Tone; hint: MessageKey }> = {
  healthy: { label: "integrations.shared.healthy", tone: "good", hint: "integrations.shared.theLastSyncSucceeded" },
  syncing: { label: "integrations.shared.syncing", tone: "info", hint: "integrations.shared.aSyncIsRunningNow" },
  pending: { label: "integrations.shared.firstSyncPending", tone: "info", hint: "integrations.shared.waitingForItsFirstSync" },
  stale: { label: "integrations.shared.stale", tone: "warn", hint: "integrations.shared.noSuccessfulSyncForAWhile" },
  degraded: { label: "integrations.shared.degraded", tone: "warn", hint: "integrations.shared.someRecordsOrSyncsFailed" },
  failing: { label: "integrations.shared.failing", tone: "danger", hint: "integrations.shared.syncsKeepFailingCheckTheCredentials" },
  disconnected: { label: "integrations.shared.disconnected", tone: "default", hint: "integrations.shared.credentialsRemovedHistoryKept" },
};

export function healthTone(health: ConnectionHealth): Tone {
  return HEALTH[health]?.tone ?? "default";
}

export function HealthBadge({ health, className }: { health: ConnectionHealth; className?: string }) {
  const { t } = useLocale();
  const meta = HEALTH[health] ?? HEALTH.healthy;
  return (
    <span title={t(meta.hint)} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", TONE[meta.tone], className)}>
      <span className="size-1.5 rounded-full bg-current" />
      {t(meta.label)}
    </span>
  );
}

export const TRIGGER_LABEL: Record<SyncTrigger, MessageKey> = {
  initial: "integrations.shared.initial",
  incremental: "integrations.shared.continued",
  manual: "integrations.shared.manual",
  scheduled: "integrations.shared.scheduled",
  webhook: "integrations.shared.webhook",
  retry: "integrations.shared.retry",
};

export const FREQUENCY_LABEL: Record<string, MessageKey | undefined> = {
  manual: "integrations.shared.onlyWhenISync",
  hourly: "integrations.shared.everyHour",
  daily: "integrations.shared.onceADay",
};

export function formatDuration(ms: number | null | undefined, locale = "en"): string {
  if (ms === null || ms === undefined) return "—";
  if (!locale.startsWith("en")) {
    // Latin digits, like the counts in the same tables.
    const part = (value: number, unit: "millisecond" | "second" | "minute", digits = 0) =>
      new Intl.NumberFormat(latinDigitsLocale(locale), { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: digits }).format(value);
    if (ms < 1000) return part(ms, "millisecond");
    if (ms < 60_000) return part(ms / 1000, "second", ms < 10_000 ? 1 : 0);
    const total = Math.round(ms / 1000);
    return `${part(Math.floor(total / 60), "minute")} ${part(total % 60, "second")}`;
  }
  if (ms < 1000) return `${ms} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${Math.round(seconds % 60)}s`;
}

async function copyText(text: string, t: ReturnType<typeof useLocale>["t"]) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(t("integrations.shared.copied"));
  } catch {
    toast.error(t("integrations.shared.copyFailedSelectTheTextAnd"));
  }
}

export function CopyButton({ value, label, className }: { value: string; label?: string; className?: string }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      aria-label={label ?? t("integrations.shared.copy")}
      title={label ?? t("integrations.shared.copy")}
      className={className}
      onClick={() => {
        void copyText(value, t);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </Button>
  );
}

/** A monospace value with a copy button: URLs, secrets, keys. */
export function CopyField({ label, value, secret, hint }: { label: string; value: string; secret?: boolean; hint?: ReactNode }) {
  const { t } = useLocale();
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div
        className={cn("flex items-center gap-1 rounded-lg border border-border bg-muted/40 py-1 ps-2.5 pe-1", secret && "border-amber-500/40 bg-amber-500/5")}
      >
        <code dir="ltr" className="min-w-0 flex-1 break-all font-mono text-xs">
          {value}
        </code>
        <CopyButton value={value} label={t("integrations.shared.copyField", { label })} />
      </div>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A code sample with a copy button. */
export function CodeBlock({ code, language, className }: { code: string; language?: string; className?: string }) {
  const { t } = useLocale();
  return (
    <div className={cn("relative overflow-hidden rounded-lg border border-border bg-muted/40", className)}>
      {language && <span className="absolute top-1.5 start-2.5 text-[10px] uppercase tracking-wide text-muted-foreground">{language}</span>}
      <CopyButton value={code} label={t("integrations.shared.copyCode")} className="absolute top-1 end-1" />
      <pre dir="ltr" className={cn("overflow-x-auto p-3 pe-9 font-mono text-xs leading-relaxed", language && "pt-6")}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** A stop-sign confirmation (delete, disconnect, revoke, revert). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  busy,
  destructive = true,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  busy?: boolean;
  destructive?: boolean;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children && <div className="space-y-3 px-6 pb-4">{children}</div>}
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" size="sm" />}>{t("integrations.shared.cancel")}</AlertDialogClose>
          <Button variant={destructive ? "destructive" : "default"} size="sm" loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}

/** Small capability chips on catalog cards. */
export function CapabilityChips({ capabilities }: { capabilities: { sync: boolean; webhook: boolean; import: boolean } }) {
  const { t } = useLocale();
  const chips = [
    capabilities.sync && t("integrations.shared.sync"),
    capabilities.webhook && t("integrations.shared.webhooks"),
    capabilities.import && t("integrations.shared.fileImport"),
  ].filter(Boolean) as string[];
  return (
    <span className="flex flex-wrap gap-1">
      {chips.map((chip) => (
        <Badge key={chip} variant="outline" size="sm">
          {chip}
        </Badge>
      ))}
    </span>
  );
}

/** FinanceOS's own connectors have a translated name; brands keep theirs. The API's name is what gets stored. */
const PROVIDER_NAME: Record<string, MessageKey | undefined> = {
  demo_bank: "integrations.providers.demoBank",
  demo_payments: "integrations.providers.demoPayments",
  generic_rest: "integrations.providers.customApi",
  generic_webhook: "integrations.providers.customWebhook",
  open_banking: "integrations.providers.bankFeeds",
  file_import: "integrations.providers.statements",
};

export function useProviderName() {
  const { t } = useLocale();
  return (entry: { provider: string; displayName: string }) => {
    const key = PROVIDER_NAME[entry.provider];
    return key ? t(key) : entry.displayName;
  };
}

/** "A → B", with the arrow pointing at B in either direction. */
export function fromTo(from: string, to: string, locale: Locale) {
  return getDirection(locale) === "rtl" ? `${isolateText(from)} ← ${isolateText(to)}` : `${from} → ${to}`;
}

/** A link to transactions in the web app: the list filtered to these ids. */
export function transactionsHref(ids: string[]): string {
  return `/transactions?period=all_time&ids=${ids.join(",")}`;
}
