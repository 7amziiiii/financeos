import { latinDigitsLocale } from "@financeos/core";
import { arPS } from "./i18n/messages/ar-PS";
import { en } from "./i18n/messages/en";

export const LOCALE_COOKIE = "financeos-locale";
export const LOCALES = ["en", "ar-PS"] as const;
export type Locale = (typeof LOCALES)[number];
export type Messages = typeof en;
type LeafPaths<T> = T extends string ? never : { [K in keyof T & string]: T[K] extends string ? K : `${K}.${LeafPaths<T[K]>}` }[keyof T & string];
export type MessageKey = LeafPaths<Messages>;
export type Direction = "ltr" | "rtl";
type LocaleMessages = typeof en | typeof arPS;

export function getLocale(value?: string | null): Locale {
  return value === "ar-PS" ? "ar-PS" : "en";
}

export function getDirection(locale: Locale): Direction {
  return locale === "ar-PS" ? "rtl" : "ltr";
}

function lookup(messages: LocaleMessages, key: string): string | undefined {
  let value: unknown = messages;
  for (const part of key.split(".")) {
    if (typeof value !== "object" || value === null || !(part in value)) return;
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === "string" ? value : undefined;
}

function collectMissing(source: unknown, target: unknown, prefix = ""): MessageKey[] {
  if (typeof source === "string") return typeof target === "string" ? [] : [prefix as MessageKey];
  if (typeof source !== "object" || source === null) return [];
  return Object.entries(source).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return collectMissing(value, (target as Record<string, unknown> | undefined)?.[key], path);
  });
}

export function missingTranslations(locale: Locale): MessageKey[] {
  return collectMissing(en, locale === "ar-PS" ? arPS : en);
}

export function translate(locale: Locale, key: MessageKey, vars: Record<string, string | number> = {}): string {
  const template = lookup(locale === "ar-PS" ? arPS : en, key) ?? lookup(en, key) ?? key;
  return template.replace(/\{([\w]+)\}/g, (placeholder, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : placeholder));
}

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(latinDigitsLocale(locale === "ar-PS" ? "ar-PS" : "en-US"), options).format(value);
}

export function formatDate(value: Date | string | number, locale: Locale, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(latinDigitsLocale(locale === "ar-PS" ? "ar-PS" : "en-US"), options).format(value instanceof Date ? value : new Date(value));
}

/** Keeps mixed Latin values (currency codes, account numbers, email) together in RTL text. */
export function isolateText(value: string | number): string {
  return `\u2068${value}\u2069`;
}

// Stable labels used by the shared UI primitives; page copy lives in catalogs above.
const primitiveLabels: Record<string, string> = {
  "common:breadcrumb.label": "Breadcrumb",
  "common:breadcrumb.more": "More",
  "common:actions.remove": "Remove",
  "common:actions.close": "Close",
  "common:sidebar.title": "Navigation",
  "common:sidebar.mobileDescription": "Move between sections",
  "common:a11y.toggleSidebar": "Toggle sidebar",
};

export const i18n = { t: (key: string) => primitiveLabels[key] ?? key.split(".").pop() ?? key };
