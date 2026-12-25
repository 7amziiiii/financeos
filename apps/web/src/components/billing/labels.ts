import { normalizeDigits } from "@financeos/core";
import type { Locale, MessageKey } from "../../lib/i18n";
import { latinDigits } from "../settings/digits";

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** A number as typed on an Arabic or Bangla keyboard, in the digits the parsers read. */
export const typedDigits = (text: string) => normalizeDigits(latinDigits(text));

/** Intl locale for dates and counts: English keeps the existing en-GB dates. */
export const intlLocale = (locale: Locale) => (locale === "en" ? "en-GB" : "ar-PS-u-nu-latn");

export function paymentStatusLabel(status: string, t: T): string {
  switch (status) {
    case "paid":
      return t("billingUi.paymentStatus.paid");
    case "pending":
      return t("billingUi.paymentStatus.pending");
    case "failed":
      return t("billingUi.paymentStatus.failed");
    case "refunded":
      return t("billingUi.paymentStatus.refunded");
    case "canceled":
      return t("billingUi.paymentStatus.canceled");
    default:
      return status;
  }
}

/** Plan dates are UTC days (an admin's "until" is 23:59:59Z), as in the billing emails. */
export const dateText = (iso: string | null | undefined, locale: Locale) =>
  iso ? new Date(iso).toLocaleDateString(intlLocale(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
