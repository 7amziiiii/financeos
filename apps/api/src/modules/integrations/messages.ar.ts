import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { map } from "rxjs";
import { translateErrorMessage } from "../../i18n/errors.ar.js";
import { localeFromCookieHeader } from "../../i18n/locale.js";

// Syncs, webhooks and imports store what happened in English (`sync_run.error_details`,
// `import_row.error`, …). It is translated when it is read, so older rows are covered too.
const EXACT: Record<string, string> = {
  OK: "تم بنجاح",
  "The integration was disconnected": "قُطع الاتصال",
  "The integration is disconnected": "الاتصال مقطوع",
  "The integration no longer exists": "لم يعد هذا الاتصال موجودًا",
  "This integration is disconnected. Reconnect it with new credentials.": "الاتصال مقطوع. أعد الاتصال ببيانات اعتماد جديدة.",
  "The sync was interrupted before it finished": "انقطعت المزامنة قبل اكتمالها",
  "The last sync was interrupted; it will retry": "انقطعت المزامنة الأخيرة وستُعاد المحاولة",
  "Another sync of this integration was already running": "كانت هناك مزامنة أخرى لهذا الاتصال قيد التنفيذ",
  "The sync failed": "فشلت المزامنة",
  "The stored credentials cannot be decrypted (was ENCRYPTION_KEY changed?). Reconnect this integration.":
    "تعذّر فك تشفير بيانات الاعتماد المحفوظة (هل تغيّر ENCRYPTION_KEY؟). أعد الاتصال.",
  "The stored credentials cannot be decrypted. Reconnect this integration.": "تعذّر فك تشفير بيانات الاعتماد المحفوظة. أعد الاتصال.",
  "The record points at something that no longer exists": "يشير السجل إلى عنصر لم يعد موجودًا",
  "Unexpected error while importing this record": "خطأ غير متوقع أثناء استيراد هذا السجل",
  "Not an importable record": "سجل غير قابل للاستيراد",
  "Ignored by one of your rules": "تم تجاهله بموجب إحدى قواعدك",
  "One of your rules asks to review this": "تطلب إحدى قواعدك مراجعة هذه المعاملة",
  "Choose the account this transfer went to": "اختر الحساب الذي وصل إليه هذا التحويل",
  "Possible duplicate": "تكرار محتمل",
  "Signature verification failed": "فشل التحقق من التوقيع",
  "No signing secret is configured for this connection": "لا يوجد سر توقيع مضبوط لهذا الاتصال",
  "The demo feed is ready: no credentials needed.": "الخلاصة التجريبية جاهزة دون بيانات اعتماد.",
  "Payout not recorded: choose a payout account in the connection settings to record payouts as transfers":
    "لم تُسجّل الدفعة: اختر حساب استلام الدفعات في إعدادات الاتصال لتسجيلها كتحويلات",
  "Received through the API: review before posting": "وردت عبر واجهة API: راجعها قبل الترحيل",
  "Received through the API: choose the account": "وردت عبر واجهة API: اختر الحساب",
  "The person who started this import can no longer write to this workspace": "لم يعد بإمكان من بدأ هذا الاستيراد الكتابة في مساحة العمل هذه",
  "Skipped: summary line": "تم التخطي: سطر ملخص",
  "Skipped: no date": "تم التخطي: بلا تاريخ",
  "Both the debit and the credit column have a value": "يحتوي كل من عمودي المدين والدائن على قيمة",
  "No amount": "لا يوجد مبلغ",
  "Already imported from this file before": "سبق استيراده من هذا الملف",
  "Already imported from another file": "سبق استيراده من ملف آخر",
  Reverted: "تم التراجع عنه",
  // Why two transactions look alike (`scoreDuplicate` in core).
  "same external record id": "معرّف السجل الخارجي نفسه",
  "same amount": "المبلغ نفسه",
  "amount within 1%": "فرق المبلغ ضمن 1%",
  "same day": "اليوم نفسه",
  "one day apart": "بفارق يوم واحد",
  "same merchant": "التاجر نفسه",
  "similar merchant": "تاجر مشابه",
  "same account": "الحساب نفسه",
  "one is already recorded as a subscription payment": "إحداهما مسجلة كدفعة اشتراك",
};

const text = (value: string | undefined) => (value === undefined ? "" : integrationMessageArabic(value));

const PATTERNS: Array<[RegExp, (...groups: string[]) => string]> = [
  [/^The (.+) connector is not available$/, (name) => `موصل ${name} غير متاح`],
  [/^(.+) does not sync; it receives webhooks$/, (name) => `لا يدعم ${name} المزامنة، بل يستقبل إشعارات الويب`],
  [
    /^(.+) has nothing to test: it receives signed webhooks\. Send a test event instead\.$/,
    (name) => `لا يوجد ما يُختبر في ${name}: فهو يستقبل إشعارات ويب موقّعة. أرسل حدثًا اختباريًا بدلًا من ذلك.`,
  ],
  [/^The saved credentials are incomplete: (.+)$/s, (detail) => `بيانات الاعتماد المحفوظة غير مكتملة: ${text(detail)}`],
  [/^The configuration is invalid: (.+)$/s, (detail) => `الإعدادات غير صالحة: ${text(detail)}`],
  [/^(\d+) of (\d+) records could not be imported: (.+)$/s, (failed, found, first) => `تعذّر استيراد ${failed} من ${found} من السجلات: ${text(first)}`],
  [/^(\d+) of (\d+) records could not be imported$/, (failed, found) => `تعذّر استيراد ${failed} من ${found} من السجلات`],
  [/^Invalid (?:transaction|revenue|expense|project|receivable|balance|skip|record): (.+)$/s, (detail) => `سجل غير صالح: ${text(detail)}`],
  [
    /^Possible duplicate of a transaction recorded on (\S+) \((.+)\)$/s,
    (day, why) => `تكرار محتمل لمعاملة مسجلة بتاريخ ${ltr(day)} (${duplicateReasonsArabic(why.split(", "))})`,
  ],
  [/^Choose the account this (.+) record belongs to$/, (name) => `اختر الحساب الذي ينتمي إليه سجل ${name} هذا`],
  [/^Imported from (.+): review before posting$/, (name) => `مستوردة من ${name}: راجعها قبل الترحيل`],
  [/^Could not post automatically: (.+)$/s, (detail) => `تعذّر الترحيل تلقائيًا: ${text(detail)}`],
  [/^(\S+) events are not imported$/, (type) => `لا تُستورد أحداث ${type}`],
  [/^(\d+) imported transactions keep their link to this integration$/, (count) => `تبقى المعاملات المستوردة (${count}) مرتبطة بهذا الاتصال`],
  [/^Skipped: one of the first (\d+) rows$/, (count) => `تم التخطي: من الصفوف الأولى (${count})`],
  [/^Unreadable date "(.*)"$/s, (value) => `تاريخ غير مقروء «${value}»`],
  [/^Unreadable amount "(.*)"$/s, (value) => `مبلغ غير مقروء «${value}»`],
  [
    /^Looks like "(.+)" on (\d{4}-\d{2}-\d{2}) \((.+)\)$/s,
    (label, day, why) => `يشبه «${label}» بتاريخ ${ltr(day)} (${duplicateReasonsArabic(why.split(", "))})`,
  ],
  [/^Looks like a transaction on (\d{4}-\d{2}-\d{2}) \((.+)\)$/s, (day, why) => `يشبه معاملة بتاريخ ${ltr(day)} (${duplicateReasonsArabic(why.split(", "))})`],
  [/^(\d+) rows could not be imported$/, (count) => `الصفوف التي تعذّر استيرادها: ${count}`],
  [/^Reverted: (\d+) transactions voided$/, (count) => `تم التراجع. المعاملات الملغاة: ${count}`],
  [/^Same transaction ID \((.+)\)$/is, (id) => `معرّف المعاملة نفسه (${id})`],
  [/^(\d+) days apart$/, (count) => `بفارق ${count} أيام`],
  [/^Stripe rejected the API key: (.+)$/s, (detail) => `رفض Stripe مفتاح API: ${detail}`],
  [
    /^The key lacks a permission this needs: (.+)\. Give the restricted key read access to Balance and Charges\.$/s,
    (detail) => `تنقص المفتاح صلاحية مطلوبة: ${detail}. امنح المفتاح المقيّد صلاحية قراءة Balance وCharges.`,
  ],
  [/^Zero-amount Stripe (.+)$/, (type) => `عملية Stripe بمبلغ صفر: ${type}`],
  [/^Stripe (.+) not recorded: no payout account is configured$/, (type) => `لم تُسجّل عملية Stripe ‏(${type}): لم يُضبط حساب استلام الدفعات`],
  [/^Stripe (.+) balance transactions are not imported$/, (type) => `لا تُستورد حركات رصيد Stripe من نوع ${type}`],
  [
    /^(Charge|Refund|Payout) (\S+) has no balance transaction yet; the next sync imports it$/,
    (_what, id) => `لا توجد حركة رصيد للعملية ${id} بعد، وستستوردها المزامنة التالية`,
  ],
  [
    /^Connected to Stripe( \(test mode\))?(?: · balance in (.+))?\.$/,
    (test, currencies) => `تم الاتصال بـ Stripe${test ? " (وضع الاختبار)" : ""}${currencies ? ` · الرصيد بعملة ${currencies}` : ""}.`,
  ],
  [/^The demo payments sandbox is ready \(charging in (.+)\)\.$/, (currency) => `بيئة المدفوعات التجريبية جاهزة (التحصيل بعملة ${currency}).`],
  [/^Reached the API, but some records do not map: (.+)$/s, (detail) => `تم الوصول إلى واجهة API، لكن تعذّرت مطابقة بعض السجلات: ${detail}`],
  [
    /^Reached the API: (.+)\.$/s,
    (list) => `تم الوصول إلى واجهة API: ${list.replace(/(\S+) returned (\d+) records/g, "$1 ($2 من السجلات)").replaceAll(", ", "، ")}.`,
  ],
  [
    /^(\S+) answered HTTP (\d+)( \(check the credentials\))?$/,
    (path, status, check) => `أجاب ${path} بالرمز HTTP ${status}${check ? " (تحقق من بيانات الاعتماد)" : ""}`,
  ],
  [/^(\S+) did not answer within (\d+) s$/, (host, seconds) => `لم يستجب ${host} خلال ${seconds} ثانية`],
  [/^Could not reach (\S+): (.+)$/s, (host, detail) => `تعذّر الوصول إلى ${host}: ${detail}`],
];

/** Digits and hyphens after Arabic letters would otherwise show the date back to front. */
function ltr(day: string): string {
  return `\u2066${day}\u2069`;
}

/** Built-in sync, webhook and import messages in Arabic; anything else comes back as it was. */
export function integrationMessageArabic(message: string): string {
  if (Object.hasOwn(EXACT, message)) return EXACT[message] as string;
  for (const [pattern, write] of PATTERNS) {
    const match = pattern.exec(message);
    if (match) return write(...(match.slice(1) as string[]));
  }
  return translateErrorMessage(message, "ar-PS");
}

/** The reasons two transactions look alike, as one Arabic phrase. */
export function duplicateReasonsArabic(reasons: string[]): string {
  return reasons
    .map((reason) => {
      const known = EXACT[reason.toLowerCase()];
      return known ?? integrationMessageArabic(reason);
    })
    .join("، ");
}

const MESSAGE_FIELDS = new Set(["message", "errorMessage", "error", "reason", "reviewReason"]);
/** Subtrees that hold the user's own data: file cells, settings, provider payloads. */
const USER_DATA = new Set(["raw", "normalized", "sampleRows", "config", "mapping", "options", "headers", "metadata", "details", "cursorBefore", "cursorAfter"]);

export function localizeIntegrationMessages(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(localizeIntegrationMessages);
  // Dates and class instances serialise themselves; only plain objects are walked.
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => {
      if (USER_DATA.has(key)) return [key, child];
      if (MESSAGE_FIELDS.has(key) && typeof child === "string") return [key, integrationMessageArabic(child)];
      return [key, localizeIntegrationMessages(child)];
    }),
  );
}

@Injectable()
export class LocalizeIntegrationMessages implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const arabic = localeFromCookieHeader(context.switchToHttp().getRequest().headers.cookie) === "ar-PS";
    return next.handle().pipe(map((body) => (arabic ? localizeIntegrationMessages(body) : body)));
  }
}
