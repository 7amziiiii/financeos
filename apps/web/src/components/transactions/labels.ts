import { getDirection, isolateText, type Locale, type MessageKey, translate } from "../../lib/i18n";
import { PERIODS } from "./filters";

/** "Cash → Bank". The arrow glyph does not mirror, so right-to-left text needs the opposite one. */
export function transferLabel(from: string, to: string, locale: Locale) {
  return getDirection(locale) === "rtl" ? `${isolateText(from)} ← ${isolateText(to)}` : `${from} → ${to}`;
}

/** Links can filter by several values at once (`status=draft,pending`); a value without a label shows as it is. */
export function filterValueLabel(group: "statuses" | "sources", value: string, locale: Locale) {
  return value
    .split(",")
    .filter(Boolean)
    .map((item) => {
      const key = `money.transactions.${group}.${item}`;
      const label = translate(locale, key as MessageKey);
      return label === key ? item : label;
    })
    .join(locale === "ar-PS" ? "\u060C " : ", ");
}

/** The period comes from the URL: an unknown one reads as the default. */
export function periodName(period: string, locale: Locale) {
  const known = PERIODS.some((item) => item.value === period) ? period : "this_month";
  return translate(locale, `money.transactions.periods.${known}` as MessageKey);
}
