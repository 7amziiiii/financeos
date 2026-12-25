import type { BillingConfigView, BillingTestResult } from "@financeos/core";
import type { Locale } from "../../i18n/locale.js";

/** FinanceOS's own sentences on Admin → Billing. A provider's message (Stripe, SSLCommerz) is not listed and passes through. */
const MESSAGES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^The saved Stripe secret key can't be decrypted .*$/, "لم نستطع قراءة مفتاح Stripe السري المحفوظ (هل تغيّر ENCRYPTION_KEY؟). الصقه مرة أخرى واحفظ."],
  [
    /^The saved Stripe webhook signing secret can't be decrypted .*$/,
    "لم نستطع قراءة رمز الحماية المحفوظ من Stripe ‏(Webhook signing secret). هل تغيّر ENCRYPTION_KEY؟ الصقه مرة أخرى واحفظ.",
  ],
  [
    /^The saved SSLCommerz store password can't be decrypted .*$/,
    "لم نستطع قراءة كلمة مرور متجر SSLCommerz المحفوظة (هل تغيّر ENCRYPTION_KEY؟). الصقها مرة أخرى واحفظ.",
  ],
  [/^Save a Stripe secret key first$/, "احفظ مفتاح Stripe السري أولًا"],
  [/^Save the SSLCommerz store ID and password first$/, "احفظ رقم متجر SSLCommerz ‏(Store ID) وكلمة مروره أولًا"],
  [/^Connected to Stripe \(live mode\)/, "تم الاتصال بـ Stripe (مدفوعات حقيقية)"],
  [/^Connected to Stripe \(test mode\)/, "تم الاتصال بـ Stripe (مدفوعات تجريبية)"],
  [/\. Add the webhook signing secret so payments are recorded\.$/, ". أضف رمز الحماية (Webhook signing secret) لتُسجَّل المدفوعات."],
  [/^Store credentials accepted \(live\)$/, "بيانات المتجر صحيحة (مدفوعات حقيقية)"],
  [/^Store credentials accepted \(sandbox\)$/, "بيانات المتجر صحيحة (مدفوعات تجريبية)"],
  [/^SSLCommerz rejected the store credentials$/, "لم تقبل SSLCommerz بيانات المتجر. تأكد من الرقم وكلمة المرور"],
];

const arabic = (text: string) => MESSAGES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);

// Applied to the response only: the configuration these come from is cached and shared by every user.
export function localizeBillingView(view: BillingConfigView, locale: Locale): BillingConfigView {
  return locale === "ar-PS" ? { ...view, problems: view.problems.map(arabic) } : view;
}

export function localizeBillingTest(result: BillingTestResult, locale: Locale): BillingTestResult {
  return locale === "ar-PS" ? { ...result, message: arabic(result.message) } : result;
}
