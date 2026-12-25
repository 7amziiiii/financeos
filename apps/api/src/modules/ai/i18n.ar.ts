import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { catchError, map } from "rxjs";
import { DomainError } from "../../common/errors.js";
import { localizeCatalog } from "../../i18n/catalog.ar.js";
import { translateErrorMessage } from "../../i18n/errors.ar.js";
import { localeFromCookieHeader } from "../../i18n/locale.js";

// What the capture pipeline, the duplicate check and the AI gateway say about their own work.
// It is stored in English and translated on the way out; anything unknown (a model's note) passes through.

const FIELDS: Record<string, string> = {
  amount: "المبلغ",
  currency: "العملة",
  date: "التاريخ",
  time: "الوقت",
  merchant: "التاجر",
  reference: "المرجع",
  type: "النوع",
  account: "الحساب",
  category: "الفئة",
  project: "المشروع",
  workspace: "مساحة العمل",
};
const METHODS: Record<string, string> = { card: "البطاقة", bank: "البنك", cash: "النقد" };
const KNOWN_FIELDS = `(?:${Object.keys(FIELDS).join("|")})(?:, (?:${Object.keys(FIELDS).join("|")}))*`;
const fieldList = (text: string) =>
  text
    .split(", ")
    .map((field) => FIELDS[field] ?? field)
    .join("، ");

const EXACT: Record<string, string> = {
  // Duplicate reasons
  "Same external record id": "معرّف السجل الخارجي نفسه",
  "Same amount": "المبلغ نفسه",
  "Amount within 1%": "فرق المبلغ لا يتجاوز 1%",
  "Same day": "اليوم نفسه",
  "One day apart": "بفارق يوم واحد",
  "2 days apart": "بفارق يومين",
  "Same merchant": "التاجر نفسه",
  "Similar merchant": "تاجر مشابه",
  "Same account": "الحساب نفسه",
  "One is already recorded as a subscription payment": "إحداهما مسجّلة كدفعة اشتراك",
  // Review reasons
  "A rule asks for review": "إحدى القواعد تطلب المراجعة",
  "One of your rules asks to review this": "إحدى قواعدك تطلب مراجعتها",
  "Choose the account this transfer went to": "اختر الحساب الذي وصل إليه التحويل",
  "Looks like a personal transaction": "تبدو معاملة شخصية",
  "Looks like a business transaction": "تبدو معاملة تخص الأعمال",
  "Read from a capture; confirm to post": "قُرئت من التقاط؛ أكّدها لترحيلها",
  // Capture notes and failures
  "This file was captured before. Open the earlier capture, or process it again anyway.": "التُقط هذا الملف سابقًا. افتح الالتقاط السابق أو أعد قراءته.",
  "No transaction was found in this file.": "لم يُعثر على معاملة في هذا الملف.",
  "Enter the details from the file by hand.": "أدخل تفاصيل الملف يدويًا.",
  "The note has no date; today was assumed.": "لا تحتوي الملاحظة على تاريخ؛ اعتُمد تاريخ اليوم.",
  "The amount could not be read": "تعذّرت قراءة المبلغ",
  "The model found no transaction in the note": "لم يجد النموذج معاملة في الملاحظة",
  "Something went wrong while reading this capture. Try again.": "حدث خطأ أثناء قراءة هذا الالتقاط. حاول مرة أخرى.",
  "This capture has no file": "لا يوجد ملف في هذا الالتقاط",
  "This HEIC photo could not be converted. Upload a screenshot or a JPEG instead (on iPhone: Settings → Camera → Formats → Most Compatible).":
    "تعذّر تحويل صورة HEIC. ارفع لقطة شاشة أو صورة JPEG بدلًا منها.",
  "This image could not be read. Upload a PNG, JPEG or WebP screenshot or photo.": "تعذّرت قراءة هذه الصورة. ارفع صورة بصيغة PNG أو JPEG أو WebP.",
  "The billing cycle or next renewal date is missing": "دورة الفوترة أو تاريخ التجديد التالي غير محدد",
  // Gateway and suggestions
  "AI is not configured on this server": "الذكاء الاصطناعي غير مهيّأ على هذا الخادم",
  "AI is not configured": "الذكاء الاصطناعي غير مهيّأ",
  "AI is turned off for this workspace": "الذكاء الاصطناعي متوقف في مساحة العمل هذه",
  "This month's AI budget is used up": "نفدت ميزانية الذكاء الاصطناعي لهذا الشهر",
  "The AI credits for this workspace are used up; the owner can add more in Plan & billing":
    "نفدت وحدات استخدام الذكاء الاصطناعي في مساحة العمل هذه؛ يمكن للمالك إضافة المزيد من الخطة والفوترة",
  "Too many AI requests; try again in a minute": "طلبات كثيرة للذكاء الاصطناعي؛ حاول مرة أخرى بعد دقيقة",
  "Rules and merchant memory placed everything": "صنّفت القواعد وذاكرة التجار كل المعاملات",
  "The model declined to process this request": "رفض النموذج معالجة هذا الطلب",
  "The model declined to continue": "رفض النموذج المتابعة",
  "The model's answer was cut off before it finished": "انقطعت إجابة النموذج قبل اكتمالها",
  "The model's answer did not match the expected format": "لم تطابق إجابة النموذج الصيغة المتوقعة",
  "The AI provider is rate limiting requests": "يحدّ مزوّد الذكاء الاصطناعي من عدد الطلبات حاليًا",
  "The AI provider did not answer in time": "لم يستجب مزوّد الذكاء الاصطناعي في الوقت المناسب",
  "Could not reach the AI provider": "تعذّر الوصول إلى مزوّد الذكاء الاصطناعي",
  "The AI provider rejected the API key": "رفض مزوّد الذكاء الاصطناعي مفتاح API",
  "The AI provider is overloaded": "مزوّد الذكاء الاصطناعي مشغول حاليًا",
  "The AI provider failed": "حدث خطأ لدى مزوّد الذكاء الاصطناعي",
};

const PATTERNS: Array<[RegExp, (m: string[]) => string]> = [
  [/^Same transaction ID \((.+)\)$/, (m) => `معرّف المعاملة نفسه (${m[1]})`],
  [/^(\d+) days apart$/, (m) => `بفارق ${m[1]} أيام`],
  [/^Possible duplicate: same transaction ID as a transaction on (.+)$/, (m) => `احتمال تكرار: معرّف المعاملة نفسه لمعاملة بتاريخ ${m[1]}`],
  [/^Possible duplicate of (?!a transaction)(.+) on (\S+)$/, (m) => `احتمال تكرار لمعاملة بقيمة ${m[1]} بتاريخ ${m[2]}`],
  [new RegExp(`^Needs (${KNOWN_FIELDS})$`), (m) => `مطلوب: ${fieldList(m[1] as string)}`],
  [new RegExp(`^Check (${KNOWN_FIELDS})$`), (m) => `راجع: ${fieldList(m[1] as string)}`],
  [/^Could not post automatically: (.+)$/s, (m) => `تعذّر الترحيل التلقائي: ${aiTextArabic(m[1] as string)}`],
  [/^Currency not shown; assumed (.+)\.$/, (m) => `العملة غير ظاهرة؛ اعتُمدت ${m[1]}.`],
  [/^(\S+) payments are in BDT; the (\S+) reading was ignored\.$/, (m) => `دفعات ${m[1]} بعملة BDT؛ تم تجاهل القراءة ${m[2]}.`],
  [/^The date read \((.+)\) is in the future; check it\.$/, (m) => `التاريخ المقروء (${m[1]}) في المستقبل؛ تحقق منه.`],
  [/^The date read \((.+)\) is more than three years ago; check it\.$/, (m) => `التاريخ المقروء (${m[1]}) مضى عليه أكثر من ثلاث سنوات؛ تحقق منه.`],
  [/^Could not read the date "(.+)"\.$/, (m) => `تعذّرت قراءة التاريخ "${m[1]}".`],
  [
    /^Paid with (.+), but no matching account exists in this workspace\.$/,
    (m) => `الدفع عبر ${METHODS[m[1] as string] ?? m[1]}، ولا يوجد حساب مطابق في مساحة العمل هذه.`,
  ],
  [/^The PDF has (\d+) pages; only the first (\d+) were read\.$/, (m) => `عدد صفحات ملف PDF هو ${m[1]}؛ قُرئت أول ${m[2]} صفحات فقط.`],
  [
    /^(.+) can't read (images|PDFs)\. Add a model that can in Admin → AI, or enter the details by hand\.$/,
    (m) => `لا يستطيع ${m[1]} قراءة ${m[2] === "PDFs" ? "ملفات PDF" : "الصور"}. أضف نموذجًا يدعمها من الإدارة ← الذكاء الاصطناعي، أو أدخل التفاصيل يدويًا.`,
  ],
];

/** One sentence of ours in Arabic, or the text unchanged. */
export function aiTextArabic(text: string): string {
  if (Object.hasOwn(EXACT, text)) return EXACT[text] as string;
  for (const [pattern, render] of PATTERNS) {
    const match = pattern.exec(text);
    if (match) return render(match as unknown as string[]);
  }
  const known = translateErrorMessage(text, "ar-PS");
  return known === text ? (localizeCatalog(text, "reason") as string) : known;
}

const TEXT_FIELDS = new Set(["reviewReason", "reasons", "notes", "fallbackReason", "error", "reason", "message"]);

export function localizeAi(value: unknown, field = ""): unknown {
  // A review reason is several sentences joined with a middle dot.
  if (typeof value === "string") {
    if (field === "reviewReason") return value.split(" · ").map(aiTextArabic).join(" · ");
    return TEXT_FIELDS.has(field) ? aiTextArabic(value) : value;
  }
  if (Array.isArray(value)) return value.map((item) => localizeAi(item, field));
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, localizeAi(child, key)]));
}

@Injectable()
export class LocalizeAiInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    if (localeFromCookieHeader(context.switchToHttp().getRequest().headers.cookie) !== "ar-PS") return next.handle();
    return next.handle().pipe(
      map((body) => localizeAi(body)),
      // "Already recorded?" is an error whose details list the matches and why they match.
      catchError((error) => {
        throw error instanceof DomainError && error.details ? new DomainError(error.status, error.message, error.code, localizeAi(error.details)) : error;
      }),
    );
  }
}
