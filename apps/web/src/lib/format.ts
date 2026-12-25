import { formatDay, formatMoney as formatMoneyText, latinDigitsLocale, type MoneyFormatOptions, relativeDays } from "@financeos/core";

export { formatDay, relativeDays };

/** A leading sign has no direction of its own, so right-to-left text would move it behind the number. */
const keepSign = (text: string) => (/^[+\-−]/.test(text) ? `\u200E${text}` : text);

/** Use this instead of the core formatter for anything shown on screen. */
export function formatMoney(minor: number, currency: string, options?: MoneyFormatOptions) {
  return keepSign(formatMoneyText(minor, currency, options));
}

/** Signed display for a transaction row: money in green with +, out plain. */
export function signedAmount(amount: number, currency: string, direction: "in" | "out", locale?: string) {
  return formatMoney(direction === "in" ? amount : -amount, currency, { locale, signed: direction === "in" });
}

export function money(minor: number | null | undefined, currency: string, options: MoneyFormatOptions = {}) {
  if (minor === null || minor === undefined) return "—";
  return formatMoney(minor, currency, options);
}

export function percentText(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return keepSign(`${value.toFixed(digits).replace(/\.0+$/, "")}%`);
}

export function titleFromKind(kind: string) {
  return kind.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

const dateLocale = (locale: string) => (locale === "en" ? "en-GB" : locale);

export function timeAgo(iso: string, locale = "en", now = Date.now()) {
  const seconds = Math.round((now - new Date(iso).getTime()) / 1000);
  if (!locale.startsWith("en")) {
    const relative = new Intl.RelativeTimeFormat(latinDigitsLocale(locale), { numeric: "auto", style: "short" });
    if (seconds < 60) return relative.format(0, "second");
    if (seconds < 3600) return relative.format(-Math.round(seconds / 60), "minute");
    if (seconds < 86_400) return relative.format(-Math.round(seconds / 3600), "hour");
    if (seconds < 30 * 86_400) return relative.format(-Math.round(seconds / 86_400), "day");
    return new Date(iso).toLocaleDateString(latinDigitsLocale(locale), { day: "numeric", month: "short", year: "numeric" });
  }
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string, locale = "en") {
  return new Date(iso).toLocaleString(latinDigitsLocale(dateLocale(locale)), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** File sizes: 812 B, 48 KB, 3.4 MB. */
export function formatBytes(bytes: number) {
  if (bytes < 1024) return `\u200E${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `\u200E${value >= 10 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, "")} ${units[unit]}`;
}
