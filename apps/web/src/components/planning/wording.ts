import type { Locale, MessageKey } from "../../lib/i18n";

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** "7 days", "1 month" with the plural form each language needs (Arabic has six). */
export function countText(unit: "days" | "months", count: number, t: Translate, locale: Locale) {
  return t(`planningUi.${unit}.${new Intl.PluralRules(locale).select(count)}`, { count });
}

/** "7d, 1d, on the day"; Arabic has no such abbreviation and spells the days out. */
export function reminderList(offsets: number[], t: Translate, locale: Locale) {
  return offsets
    .map((o) =>
      o === 0 ? t("subscriptionsUi.detail.onTheDay") : locale === "en" ? `${o}d` : t("planning.shared.daysBefore", { days: countText("days", o, t, locale) }),
    )
    .join(locale === "ar-PS" ? "، " : ", ");
}

/** A signed percentage; the mark keeps the sign before the number in right-to-left text. */
export const signedPercent = (value: number) => `\u200E${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}%`;

/** "from → to", pointing the way the text reads. */
export const arrowFor = (locale: Locale) => (locale === "ar-PS" ? "←" : "→");

const DUPLICATE_REASON_KEYS: Record<string, MessageKey> = {
  "Same external record id": "planningUi.duplicateReasons.externalId",
  "Same amount": "planningUi.duplicateReasons.sameAmount",
  "Amount within 1%": "planningUi.duplicateReasons.closeAmount",
  "Same day": "planningUi.duplicateReasons.sameDay",
  "Same merchant": "planningUi.duplicateReasons.sameMerchant",
  "Similar merchant": "planningUi.duplicateReasons.similarMerchant",
  "Same account": "planningUi.duplicateReasons.sameAccount",
  "One is already recorded as a subscription payment": "planningUi.duplicateReasons.subscriptionPayment",
};

/** The finance engine explains a possible duplicate in English; this is what the person reads. */
export function duplicateReason(reason: string, t: Translate, locale: Locale): string {
  if (locale === "en") return reason;
  const key = DUPLICATE_REASON_KEYS[reason];
  if (key) return t(key);
  const apart = /^(One|\d+) days? apart$/.exec(reason);
  if (apart) return t("planningUi.duplicateReasons.daysApart", { days: countText("days", apart[1] === "One" ? 1 : Number(apart[1]), t, locale) });
  const id = /^Same transaction ID \((.+)\)$/.exec(reason);
  return id ? t("planningUi.duplicateReasons.transactionId", { id: id[1] as string }) : reason;
}
