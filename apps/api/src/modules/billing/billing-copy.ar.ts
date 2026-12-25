import type { BillingConfigView, BillingTestResult } from "@financeos/core";
import type { Locale } from "../../i18n/locale.js";

/** FinanceOS's own sentences on Admin → Billing. A provider's message (Stripe, SSLCommerz) is not listed and passes through. */
const MESSAGES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^The saved Stripe secret key can't be decrypted .*$/, "تعذّر فك تشفير مفتاح Stripe السري المحفوظ (هل تغيّر ENCRYPTION_KEY؟). الصقه مجددًا واحفظ."],
  [
    /^The saved Stripe webhook signing secret can't be decrypted .*$/,
    "تعذّر فك تشفير مفتاح توقيع Webhook المحفوظ لـ Stripe (هل تغيّر ENCRYPTION_KEY؟). الصقه مجددًا واحفظ.",
  ],
  [
    /^The saved SSLCommerz store password can't be decrypted .*$/,
    "تعذّر فك تشفير كلمة مرور متجر SSLCommerz المحفوظة (هل تغيّر ENCRYPTION_KEY؟). الصقها مجددًا واحفظ.",
  ],
  [/^Save a Stripe secret key first$/, "احفظ مفتاح Stripe السري أولًا"],
  [/^Save the SSLCommerz store ID and password first$/, "احفظ معرّف متجر SSLCommerz وكلمة مروره أولًا"],
  [/^Connected to Stripe \(live mode\)/, "تم الاتصال بـ Stripe (الوضع الحقيقي)"],
  [/^Connected to Stripe \(test mode\)/, "تم الاتصال بـ Stripe (وضع الاختبار)"],
  [/\. Add the webhook signing secret so payments are recorded\.$/, ". أضف مفتاح توقيع Webhook لتُسجَّل المدفوعات."],
  [/^Store credentials accepted \(live\)$/, "قُبلت بيانات اعتماد المتجر (الوضع الحقيقي)"],
  [/^Store credentials accepted \(sandbox\)$/, "قُبلت بيانات اعتماد المتجر (بيئة الاختبار)"],
  [/^SSLCommerz rejected the store credentials$/, "رفضت SSLCommerz بيانات اعتماد المتجر"],
];

const arabic = (text: string) => MESSAGES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);

// Applied to the response only: the configuration these come from is cached and shared by every user.
export function localizeBillingView(view: BillingConfigView, locale: Locale): BillingConfigView {
  return locale === "ar-PS" ? { ...view, problems: view.problems.map(arabic) } : view;
}

export function localizeBillingTest(result: BillingTestResult, locale: Locale): BillingTestResult {
  return locale === "ar-PS" ? { ...result, message: arabic(result.message) } : result;
}
