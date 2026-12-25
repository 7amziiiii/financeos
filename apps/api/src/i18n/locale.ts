import { inArray } from "drizzle-orm";
import { db, type Executor } from "../db/index.js";
import { userSettings } from "../db/schema/index.js";

/** The languages the API speaks. English is the default and the fallback. */
export type Locale = "en" | "ar-PS";

export const LOCALES: readonly Locale[] = ["en", "ar-PS"];
export const DEFAULT_LOCALE: Locale = "en";
/** Set by the web app on every request; the API reads it for error messages. */
export const LOCALE_COOKIE = "financeos-locale";

/** Anything that is not exactly `ar-PS` is English. */
export function normalizeLocale(value: unknown): Locale {
  return value === "ar-PS" ? "ar-PS" : DEFAULT_LOCALE;
}

/** Choose the variant for a locale. Both variants are required, so a missing translation is a compile error. */
export function pick<T>(locale: Locale, variants: { en: T; ar: T }): T {
  return locale === "ar-PS" ? variants.ar : variants.en;
}

export const isRtl = (locale: Locale) => locale === "ar-PS";

/** The `dir` attribute for a locale's documents. */
export const dirFor = (locale: Locale): "ltr" | "rtl" => (isRtl(locale) ? "rtl" : "ltr");

/** The locale in a `Cookie` header, or English when it is absent or unknown. */
export function localeFromCookieHeader(header: string | undefined | null): Locale {
  if (!header) return DEFAULT_LOCALE;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === LOCALE_COOKIE) {
      try {
        return normalizeLocale(decodeURIComponent(rest.join("=")));
      } catch {
        return DEFAULT_LOCALE;
      }
    }
  }
  return DEFAULT_LOCALE;
}

/** The saved locale of one user (`userSettings.preferences.locale`). Falls back to English, never throws. */
export async function localeForUser(userId: string | null | undefined, exec: Executor = db): Promise<Locale> {
  if (!userId) return DEFAULT_LOCALE;
  const map = await localesForUsers([userId], exec);
  return map.get(userId) ?? DEFAULT_LOCALE;
}

/** Saved locales for many users at once. Users without a row map to English. */
export async function localesForUsers(userIds: string[], exec: Executor = db): Promise<Map<string, Locale>> {
  const result = new Map<string, Locale>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (!unique.length) return result;
  try {
    const rows = await exec
      .select({ userId: userSettings.userId, preferences: userSettings.preferences })
      .from(userSettings)
      .where(inArray(userSettings.userId, unique));
    for (const row of rows) result.set(row.userId, normalizeLocale(row.preferences?.locale));
  } catch {
    // A failed preference lookup must not stop an email or a notification: English is the fallback.
  }
  return result;
}
