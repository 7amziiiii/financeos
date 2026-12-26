import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { map } from "rxjs";
import { translateErrorMessage } from "../../i18n/errors.ar.js";
import { localeFromCookieHeader } from "../../i18n/locale.js";

// Syncs, webhooks and imports store what happened in English (`sync_run.error_details`,
// `import_row.error`, …). It is translated when it is read, so older rows are covered too.
const EXACT: Record<string, string> = {
  OK: "تم بنجاح",
  "The integration was disconnected": "أُلغي ربط هذا التطبيق",
  "The integration is disconnected": "هذا التطبيق غير مربوط",
  "The integration no longer exists": "هذا الربط لم يعد موجودًا",
  "This integration is disconnected. Reconnect it with new credentials.": "هذا التطبيق غير مربوط. أعد ربطه ببيانات دخول جديدة.",
  "The sync was interrupted before it finished": "توقف جلب البيانات قبل أن يكتمل",
  "The last sync was interrupted; it will retry": "توقف جلب البيانات قبل أن يكتمل، وسنحاول مرة أخرى",
  "The plan doesn't include connections, so syncing is paused. Upgrade to Pro to start it again.":
    "باقتك لا تشمل ربط التطبيقات، لذلك توقف جلب البيانات. انتقل إلى باقة Pro ليعود.",
  "Another sync of this integration was already running": "كنا نجلب البيانات من هذا التطبيق في الوقت نفسه",
  "The sync failed": "لم ننجح في جلب البيانات",
  "The stored credentials cannot be decrypted (was ENCRYPTION_KEY changed?). Reconnect this integration.":
    "لم نستطع قراءة بيانات الدخول المحفوظة (هل تغيّر ENCRYPTION_KEY؟). أعد ربط التطبيق.",
  "The stored credentials cannot be decrypted. Reconnect this integration.": "لم نستطع قراءة بيانات الدخول المحفوظة. أعد ربط التطبيق.",
  "The record points at something that no longer exists": "هذه المعاملة مرتبطة بشيء لم يعد موجودًا",
  "Unexpected error while importing this record": "حدث خطأ أثناء إضافة هذه المعاملة",
  "Not an importable record": "لا يمكن إضافة هذا السجل",
  "Ignored by one of your rules": "تركناه حسب إحدى قواعدك",
  "One of your rules asks to review this": "تطلب إحدى قواعدك مراجعة هذه المعاملة",
  "Choose the account this transfer went to": "اختر الحساب الذي وصل إليه هذا التحويل",
  "Possible duplicate": "قد تكون مكررة",
  "Signature verification failed": "رمز التحقق غير صحيح",
  "No signing secret is configured for this connection": "لم يُدخل رمز الحماية لهذا الربط",
  "The demo feed is ready: no credentials needed.": "المثال التجريبي جاهز، ولا يحتاج إلى بيانات دخول.",
  "Payout not recorded: choose a payout account in the connection settings to record payouts as transfers":
    "لم نسجّل التحويل إلى بنكك: اختر الحساب الذي تصل إليه التحويلات من إعدادات الربط",
  "Received through the API: review before posting": "وصلت من برنامج مربوط: راجعها قبل تسجيلها",
  "Received through the API: choose the account": "وصلت من برنامج مربوط: اختر الحساب",
  "The person who started this import can no longer write to this workspace": "الشخص الذي رفع هذا الملف لم يعد يستطيع الإضافة إلى هذا الدفتر",
  "Skipped: summary line": "لم يُضف: سطر مجموع وليس معاملة",
  "Skipped: no date": "لم يُضف: بلا تاريخ",
  "Both the debit and the credit column have a value": "يوجد مبلغ في عمود المال الخارج وعمود المال الداخل معًا",
  "No amount": "لا يوجد مبلغ",
  "Already imported from this file before": "أُضيف من هذا الملف من قبل",
  "Already imported from another file": "أُضيف من ملف آخر من قبل",
  Reverted: "تم التراجع عنه",
  // Why two transactions look alike (`scoreDuplicate` in core).
  "same external record id": "رقم العملية نفسه عند المصدر",
  "same amount": "المبلغ نفسه",
  "amount within 1%": "المبلغ نفسه تقريبًا",
  "same day": "اليوم نفسه",
  "one day apart": "بفارق يوم واحد",
  "same merchant": "المتجر أو الشخص نفسه",
  "similar merchant": "اسم متجر أو شخص مشابه",
  "same account": "الحساب نفسه",
  "one is already recorded as a subscription payment": "إحداهما مسجلة كدفعة اشتراك",
};

const text = (value: string | undefined) => (value === undefined ? "" : integrationMessageArabic(value));

const PATTERNS: Array<[RegExp, (...groups: string[]) => string]> = [
  [/^The (.+) connector is not available$/, (name) => `ربط ${name} غير متاح`],
  [/^(.+) does not sync; it receives webhooks$/, (name) => `تصل البيانات من ${name} وحدها، ولا داعي لجلبها`],
  [/^(.+) has nothing to test: it receives signed webhooks\. Send a test event instead\.$/, (name) => `لتجربة ${name}، أرسل عملية تجريبية.`],
  [/^The saved credentials are incomplete: (.+)$/s, (detail) => `بيانات الدخول المحفوظة ناقصة: ${text(detail)}`],
  [/^The configuration is invalid: (.+)$/s, (detail) => `توجد إعدادات غير صحيحة: ${text(detail)}`],
  [/^(\d+) of (\d+) records could not be imported: (.+)$/s, (failed, found, first) => `معاملات لم تُضف: ${failed} من ${found}. السبب: ${text(first)}`],
  [/^(\d+) of (\d+) records could not be imported$/, (failed, found) => `معاملات لم تُضف: ${failed} من ${found}`],
  [/^Invalid (?:transaction|revenue|expense|project|receivable|balance|skip|record): (.+)$/s, (detail) => `بيانات غير صحيحة: ${text(detail)}`],
  [
    /^Possible duplicate of a transaction recorded on (\S+) \((.+)\)$/s,
    (day, why) => `قد تكون مكررة، فهي تشبه معاملة بتاريخ ${ltr(day)} (${duplicateReasonsArabic(why.split(", "))})`,
  ],
  [/^Choose the account this (.+) record belongs to$/, (name) => `اختر الحساب لهذه المعاملة من ${name}`],
  [/^Imported from (.+): review before posting$/, (name) => `وصلت من ${name}: راجعها قبل تسجيلها`],
  [/^Could not post automatically: (.+)$/s, (detail) => `لم تُسجّل تلقائيًا: ${text(detail)}`],
  [/^(\S+) events are not imported$/, (type) => `لا نضيف العمليات من نوع ${type}`],
  [/^(\d+) imported transactions keep their link to this integration$/, (count) => `بقيت المعاملات التي أضافها هذا الربط (${count})`],
  [/^Skipped: one of the first (\d+) rows$/, (count) => `لم يُضف: من الأسطر الأولى التي طلبت تركها (${count})`],
  [/^Unreadable date "(.*)"$/s, (value) => `لم نفهم التاريخ «${value}»`],
  [/^Unreadable amount "(.*)"$/s, (value) => `لم نفهم المبلغ «${value}»`],
  [
    /^Looks like "(.+)" on (\d{4}-\d{2}-\d{2}) \((.+)\)$/s,
    (label, day, why) => `يشبه «${label}» بتاريخ ${ltr(day)} (${duplicateReasonsArabic(why.split(", "))})`,
  ],
  [/^Looks like a transaction on (\d{4}-\d{2}-\d{2}) \((.+)\)$/s, (day, why) => `يشبه معاملة بتاريخ ${ltr(day)} (${duplicateReasonsArabic(why.split(", "))})`],
  [/^(\d+) rows could not be imported$/, (count) => `أسطر لم تُضف: ${count}`],
  [/^Reverted: (\d+) transactions voided$/, (count) => `تم التراجع. المعاملات الملغاة: ${count}`],
  [/^Same transaction ID \((.+)\)$/is, (id) => `رقم العملية نفسه (${id})`],
  [/^(\d+) days apart$/, (count) => (count === "2" ? "بفارق يومين" : `بفارق ${count} أيام`)],
  [/^Stripe rejected the API key: (.+)$/s, (detail) => `لم يقبل Stripe هذا المفتاح: ${detail}`],
  [
    /^The key lacks a permission this needs: (.+)\. Give the restricted key read access to Balance and Charges\.$/s,
    (detail) => `المفتاح لا يسمح بكل ما نحتاجه: ${detail}. اسمح له في Stripe بقراءة Balance وCharges.`,
  ],
  [/^Zero-amount Stripe (.+)$/, (type) => `عملية Stripe بمبلغ صفر: ${type}`],
  [/^Stripe (.+) not recorded: no payout account is configured$/, (type) => `لم تُسجّل عملية Stripe ‏(${type}): لم تختر الحساب الذي تصل إليه التحويلات`],
  [/^Stripe (.+) balance transactions are not imported$/, (type) => `لا نضيف عمليات Stripe من نوع ${type}`],
  [
    /^(Charge|Refund|Payout) (\S+) has no balance transaction yet; the next sync imports it$/,
    (_what, id) => `العملية ${id} لم تكتمل في Stripe بعد، وسنضيفها في المرة القادمة`,
  ],
  [
    /^Connected to Stripe( \(test mode\))?(?: · balance in (.+))?\.$/,
    (test, currencies) => `تم ربط Stripe${test ? " (وضع الاختبار)" : ""}${currencies ? ` · الرصيد بعملة ${currencies}` : ""}.`,
  ],
  [/^The demo payments sandbox is ready \(charging in (.+)\)\.$/, (currency) => `المثال التجريبي جاهز (بعملة ${currency}).`],
  [/^Reached the API, but some records do not map: (.+)$/s, (detail) => `وصلنا إلى برنامجك، لكن لم نفهم بعض بياناته: ${detail}`],
  [
    /^Reached the API: (.+)\.$/s,
    (list) => `وصلنا إلى برنامجك: ${list.replace(/(\S+) returned (\d+) records/g, "$1 (عدد السجلات: $2)").replaceAll(", ", "، ")}.`,
  ],
  [
    /^(\S+) answered HTTP (\d+)( \(check the credentials\))?$/,
    (path, status, check) => `رد ${path} بخطأ HTTP ${status}${check ? " (تأكد من بيانات الدخول)" : ""}`,
  ],
  [/^(\S+) did not answer within (\d+) s$/, (host, seconds) => `لم يرد ${host} في الوقت المحدد (بالثواني: ${seconds})`],
  [/^Could not reach (\S+): (.+)$/s, (host, detail) => `لم نستطع الاتصال بـ ${host}: ${detail}`],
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
