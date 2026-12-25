"use client";

import { latinDigitsLocale } from "@financeos/core";
import { AlertTriangle, Camera, FileText, Info, type LucideIcon, Mic, Receipt, ShieldAlert, Sparkles, Type } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useApp } from "@/components/app/app-context";
import { Badge } from "@/components/ui/badge";
import type { AiStatusView, CaptureKind, CaptureStage, ConfidenceSource } from "@/lib/api/types/ai";
import { cn } from "@/lib/cn";
import { formatDateTime, timeAgo } from "@/lib/format";
import type { Locale, MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";

/** A drill-down to exact transactions, whatever their dates. */
export function transactionsHref(ids: string[]): string {
  return `/transactions?ids=${ids.join(",")}&period=all_time`;
}

/** AI spend is dollars and fractions of a cent, not ledger money. */
export function usd(value: number | null | undefined, digits?: number): string {
  if (value === null || value === undefined) return "—";
  const places = digits ?? (value > 0 && value < 1 ? 4 : 2);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: places }).format(value);
}

export function captureDateTime(value: string, locale: Locale) {
  if (locale === "en") return formatDateTime(value);
  return new Date(value).toLocaleString(latinDigitsLocale(locale), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function captureTimeAgo(value: string, locale: Locale) {
  if (locale === "en") return timeAgo(value);
  const timestamp = new Date(value).getTime();
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const relative = new Intl.RelativeTimeFormat(latinDigitsLocale(locale), { numeric: "auto" });
  if (Math.abs(seconds) < 60) return relative.format(0, "second");
  if (Math.abs(seconds) < 3600) return relative.format(Math.round(seconds / 60), "minute");
  if (Math.abs(seconds) < 86400) return relative.format(Math.round(seconds / 3600), "hour");
  if (Math.abs(seconds) < 2592000) return relative.format(Math.round(seconds / 86400), "day");
  return new Date(timestamp).toLocaleDateString(latinDigitsLocale(locale), { day: "numeric", month: "short", year: "numeric" });
}

const STAGE_LABELS: Record<CaptureStage, MessageKey> = {
  received: "ai.shared.reading",
  processing: "ai.shared.reading",
  suggested: "ai.shared.needsReview",
  confirmed: "ai.shared.posted",
  posted: "ai.shared.autoPosted",
  failed: "ai.shared.couldntRead",
  discarded: "ai.shared.discarded",
};

const STAGE_VARIANT: Record<CaptureStage, "success" | "warning" | "error" | "info" | "secondary"> = {
  received: "info",
  processing: "info",
  suggested: "warning",
  confirmed: "success",
  posted: "success",
  failed: "error",
  discarded: "secondary",
};

export function StageBadge({ stage }: { stage: CaptureStage }) {
  const { t } = useLocale();
  return <Badge variant={STAGE_VARIANT[stage]}>{t(STAGE_LABELS[stage])}</Badge>;
}

export const CAPTURE_KIND: Record<CaptureKind, { label: MessageKey; icon: LucideIcon }> = {
  screenshot: { label: "ai.shared.screenshot", icon: Camera },
  receipt: { label: "ai.shared.receipt", icon: Receipt },
  pdf: { label: "ai.shared.pdf", icon: FileText },
  text: { label: "ai.shared.text", icon: Type },
  voice: { label: "ai.shared.voice", icon: Mic },
  email: { label: "ai.shared.email", icon: FileText },
};

const SOURCE_LABELS: Record<ConfidenceSource, MessageKey> = {
  rule: "ai.shared.fromARule",
  merchant: "ai.shared.fromMerchantMemory",
  ai: "ai.shared.ai",
  parser: "ai.shared.fromYourWords",
  user: "ai.shared.you",
};

/** Where a suggested value came from. Rules and memory outrank the model. */
export function SourceTag({ source, className }: { source: ConfidenceSource | null | undefined; className?: string }) {
  const { t } = useLocale();
  if (!source) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded px-1 py-px text-[10px] font-medium leading-4",
        source === "ai" ? "bg-violet-500/10 text-violet-700 dark:text-violet-300" : "bg-muted text-muted-foreground",
        className,
      )}
    >
      {source === "ai" && <Sparkles className="size-2.5" />}
      {t(SOURCE_LABELS[source])}
    </span>
  );
}

const REASON_TEXT: Record<NonNullable<AiStatusView["reason"]>, MessageKey> = {
  not_configured: "ai.shared.aiIsntSetUpOnThisServer",
  disabled: "ai.shared.aiIsTurnedOffForThisWorkspace",
  budget: "ai.shared.thisMonthsAiBudgetIsUsedUp",
  credits: "ai.shared.theAiCreditsAreUsedUp",
};

/**
 * Says plainly what still works when the model is unavailable: notes are read
 * by the built-in parser, files are kept for manual entry.
 */
export function AiAvailabilityNotice({ status, className }: { status: AiStatusView | null; className?: string }) {
  const { t } = useLocale();
  const { canManage } = useApp();
  if (!status || status.available) return null;
  return (
    <div className={cn("flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2.5 text-sm", className)}>
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium">{status.reason ? t(REASON_TEXT[status.reason]) : t("ai.shared.aiIsUnavailableRightNow")}</p>
        <p className="text-muted-foreground text-xs">
          {t("ai.shared.textAndVoiceNotesAreStillRead")}
          {status.reason === "credits" ? (
            <>
              {" "}
              <Link href="/settings/billing" className="underline underline-offset-4 hover:text-foreground">
                {t("ai.shared.getMoreCredits")}
              </Link>
            </>
          ) : (
            canManage && (
              <>
                {" "}
                <Link href="/settings/ai" className="underline underline-offset-4 hover:text-foreground">
                  {t("ai.shared.aiSettings")}
                </Link>
              </>
            )
          )}
        </p>
      </div>
    </div>
  );
}

/** A quiet coloured strip with an icon, for notes and warnings inside a card. */
export function Callout({
  tone = "info",
  icon,
  title,
  children,
  action,
  className,
}: {
  tone?: "info" | "warn" | "danger";
  icon?: LucideIcon;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const Icon = icon ?? (tone === "info" ? Info : AlertTriangle);
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg px-3 py-2 text-sm",
        tone === "info" && "bg-sky-500/8 text-sky-900 dark:text-sky-200",
        tone === "warn" && "border border-amber-500/30 bg-amber-500/5 text-amber-900 dark:text-amber-200",
        tone === "danger" && "border border-red-500/30 bg-red-500/5 text-red-900 dark:text-red-200",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0 opacity-80" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="text-xs opacity-90">{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Segmented tabs, as used across reports: `bg-muted/50 p-1` with a raised active tab. */
export function Segmented<T extends string>({
  value,
  onChange,
  items,
  className,
  size = "sm",
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  items: Array<{ value: T; label: string; icon?: LucideIcon; count?: number }>;
  className?: string;
  size?: "sm" | "md";
  label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("flex items-center gap-1 overflow-x-auto rounded-lg bg-muted/50 p-1", className)}>
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md transition-colors",
              // md tabs share the row: on a phone they shrink and drop their icons instead of overflowing.
              size === "md" ? "min-w-0 flex-1 px-1.5 py-1.5 text-[13px] sm:px-3 sm:text-sm" : "shrink-0 px-2.5 py-1 text-xs",
              active ? "bg-background font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Icon && <Icon className={size === "md" ? "hidden size-4 shrink-0 sm:block" : "size-3.5"} />}
            {item.label}
            {item.count !== undefined && item.count > 0 && (
              <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-muted-foreground">{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
