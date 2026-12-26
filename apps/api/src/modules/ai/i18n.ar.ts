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
  merchant: "المتجر أو الشخص",
  reference: "رقم العملية",
  type: "النوع",
  account: "الحساب",
  category: "التصنيف",
  project: "المشروع",
  workspace: "الدفتر",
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
  "Same external record id": "رقم العملية نفسه عند المصدر",
  "Same amount": "المبلغ نفسه",
  "Amount within 1%": "المبلغ نفسه تقريبًا",
  "Same day": "اليوم نفسه",
  "One day apart": "بفارق يوم واحد",
  "2 days apart": "بفارق يومين",
  "Same merchant": "المتجر أو الشخص نفسه",
  "Similar merchant": "اسم متجر أو شخص مشابه",
  "Same account": "الحساب نفسه",
  "One is already recorded as a subscription payment": "إحداهما مسجّلة كدفعة اشتراك",
  // Review reasons
  "A rule asks for review": "إحدى القواعد تطلب المراجعة",
  "One of your rules asks to review this": "إحدى قواعدك تطلب مراجعتها",
  "Choose the account this transfer went to": "اختر الحساب الذي وصل إليه التحويل",
  "Looks like a personal transaction": "تبدو معاملة شخصية",
  "Looks like a business transaction": "تبدو معاملة تخص العمل",
  "Read from a capture; confirm to post": "قرأناها مما أضفته. أكّدها لتُسجّل",
  // Capture notes and failures
  "This file was captured before. Open the earlier capture, or process it again anyway.":
    "أضفت هذا الملف من قبل. افتح الإضافة السابقة أو اطلب قراءته مرة أخرى.",
  "No transaction was found in this file.": "لم نجد معاملة في هذا الملف.",
  "Enter the details from the file by hand.": "اكتب بيانات الملف بنفسك.",
  "The note has no date; today was assumed.": "لم تذكر التاريخ، فاستخدمنا تاريخ اليوم.",
  "The note mentions a day that could not be read; today was used. Check the date.": "ذكرت يومًا لم نفهمه، فاستخدمنا تاريخ اليوم. تأكد من التاريخ.",
  "The note has another number. If it is a second payment, add it too.": "يوجد رقم آخر فيما كتبته. إذا كان دفعة ثانية، أضفها أيضًا.",
  "The pages of this PDF could not be counted. Upload pictures of the pages you need": "لم نستطع معرفة عدد صفحات هذا الملف. ارفع صورًا للصفحات التي تحتاجها",
  "The amount could not be read": "لم نستطع قراءة المبلغ",
  "The model found no transaction in the note": "لم نجد معاملة فيما كتبته",
  "Something went wrong while reading this capture. Try again.": "حدث خطأ أثناء القراءة. حاول مرة أخرى.",
  "This capture has no file": "لا يوجد ملف في هذه الإضافة",
  "This HEIC photo could not be converted. Upload a screenshot or a JPEG instead (on iPhone: Settings → Camera → Formats → Most Compatible).":
    "لم نستطع فتح صورة HEIC هذه. ارفع صورة شاشة أو صورة JPEG بدلًا منها.",
  "This image could not be read. Upload a PNG, JPEG or WebP screenshot or photo.": "لم نستطع قراءة هذه الصورة. ارفع صورة بصيغة PNG أو JPEG أو WebP.",
  "The billing cycle or next renewal date is missing": "لم نعرف كل كم يتجدد الاشتراك أو موعد التجديد القادم",
  // Gateway and suggestions
  "AI is not configured on this server": "الذكاء الاصطناعي غير جاهز بعد في هذا التطبيق",
  "AI is turned off for this workspace": "الذكاء الاصطناعي متوقف في هذا الدفتر",
  "This month's AI budget is used up": "انتهى المبلغ المخصص للذكاء الاصطناعي هذا الشهر",
  "The AI credits for this workspace are used up; the owner can add more in Plan & billing":
    "انتهت وحدات الذكاء الاصطناعي في هذا الدفتر. يمكن لصاحب الدفتر زيادتها من «الباقة والدفع»",
  "Too many AI requests; try again in a minute": "طلبات كثيرة الآن. حاول مرة أخرى بعد دقيقة",
  "Rules and merchant memory placed everything": "صنّفنا كل المعاملات حسب قواعدك واختياراتك السابقة",
};

const PATTERNS: Array<[RegExp, (m: string[]) => string]> = [
  [/^Same transaction ID \((.+)\)$/, (m) => `رقم العملية نفسه (${m[1]})`],
  [/^(\d+) days apart$/, (m) => `بفارق ${m[1]} أيام`],
  [/^Possible duplicate: same transaction ID as a transaction on (.+)$/, (m) => `قد تكون مكررة: رقم العملية نفسه موجود في معاملة بتاريخ ${m[1]}`],
  [/^Possible duplicate of (?!a transaction)(.+) on (\S+)$/, (m) => `قد تكون مكررة: توجد معاملة بمبلغ ${m[1]} بتاريخ ${m[2]}`],
  [new RegExp(`^Needs (${KNOWN_FIELDS})$`), (m) => `مطلوب: ${fieldList(m[1] as string)}`],
  [new RegExp(`^Check (${KNOWN_FIELDS})$`), (m) => `راجع: ${fieldList(m[1] as string)}`],
  [/^Could not post automatically: (.+)$/s, (m) => `لم تُسجّل تلقائيًا: ${aiTextArabic(m[1] as string)}`],
  [/^Currency not shown; assumed (.+)\.$/, (m) => `لم تظهر العملة، فاستخدمنا ${m[1]}.`],
  [/^(\S+) payments are in BDT; the (\S+) reading was ignored\.$/, (m) => `دفعات ${m[1]} تكون بعملة BDT، لذلك لم نستخدم ${m[2]}.`],
  [/^The date read \((.+)\) is in the future; check it\.$/, (m) => `التاريخ (${m[1]}) لم يأتِ بعد. تأكد منه.`],
  [/^The date read \((.+)\) is more than three years ago; check it\.$/, (m) => `التاريخ (${m[1]}) مضى عليه أكثر من ثلاث سنوات. تأكد منه.`],
  [/^Could not read the date "(.+)"\.$/, (m) => `لم نستطع قراءة التاريخ "${m[1]}".`],
  [
    /^Paid with (.+), but no matching account exists in this workspace\.$/,
    (m) => `الدفع عبر ${METHODS[m[1] as string] ?? m[1]}، ولا يوجد حساب مناسب له في هذا الدفتر.`,
  ],
  [/^The PDF has (\d+) pages; only the first (\d+) were read\.$/, (m) => `عدد صفحات ملف PDF هو ${m[1]}، وقرأنا أول ${m[2]} فقط.`],
  [
    /^The PDF has (\d+) pages, and at most (\d+) can be read at once\. Upload a file with fewer pages$/,
    (m) => `في هذا الملف ${m[1]} صفحة، ونستطيع قراءة ${m[2]} صفحات فقط في المرة الواحدة. ارفع ملفًا بصفحات أقل`,
  ],
  [
    /^(.+) can't read (images|PDFs)\. Add a model that can in Admin → AI, or enter the details by hand\.$/,
    (m) => `لا يستطيع ${m[1]} قراءة ${m[2] === "PDFs" ? "ملفات PDF" : "الصور"}. أضف نموذجًا آخر من الإدارة ← الذكاء الاصطناعي، أو اكتب البيانات بنفسك.`,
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
