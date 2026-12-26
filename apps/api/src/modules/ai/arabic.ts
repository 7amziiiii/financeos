import {
  type AskIntent,
  COMMON_CURRENCIES,
  type Day,
  type Direction,
  type ParsedEntry,
  type ParsedQuestion,
  parseEntry,
  parseQuestion,
  unreadParts,
} from "@financeos/core";

// The core parsers read English, Banglish and Bangla. This file reads Arabic notes and
// questions with the same rules, so the built-in answers work without a model.

const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/u;
export const hasArabic = (text: string) => ARABIC_SCRIPT.test(text);

/** Arabic-Indic (and Persian) digits and separators to ASCII: "١٬٢٥٠٫٥" → "1,250.5". */
export function latinDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/(?<=\d)\u066B(?=\d)/g, ".")
    .replace(/(?<=\d)\u066C(?=\d)/g, ",");
}

/** One spelling per word: no vowel marks, plain alef and yeh. The patterns below are written in this form. */
export function plainArabic(text: string): string {
  return latinDigits(text)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي");
}

// Whole words, with the prefixes Arabic writes together with them (و ف ب ل ك, and the article).
const words = (list: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:[وف])?(?:[بلك])?(?:ال|ل)?(?:${list})(?![\\p{L}\\p{N}])`, "u");

const CATEGORIES: Array<[RegExp, string]> = [
  [words("ذكاء الاصطناعي|ذكاء اصطناعي"), "AI & APIs"],
  [words("غداء|عشاء|فطور|مطعم|مطاعم|قهوة|طعام|اكل"), "Restaurants"],
  [words("بقالة|خضار|خضروات|سوبرماركت|سوبر ماركت"), "Groceries"],
  [words("تاكسي|مواصلات|بنزين|وقود|باص|حافلة"), "Transport"],
  [words("كهرباء"), "Electricity"],
  [words("مياه|ماء"), "Water"],
  [words("غاز"), "Gas"],
  [words("انترنت"), "Internet"],
  [words("ايجار|اجار"), "Rent"],
  [words("دواء|ادوية|صيدلية|طبيب|مستشفي"), "Health"],
  [words("مدرسة|جامعة|دروس"), "Education"],
  [words("ملابس|احذية"), "Shopping"],
];

const LOAN_GIVEN = words("اقرضت|سلفت|ادنت");
const LOAN_TAKEN = words("اقترضت|استلفت|استدنت");
const TRANSFER = words("حولت|تحويل|نقلت");
const REFUND = words("استرداد|استرجعت|استرجاع");
const INCOME = words("راتب|راتبي|راتبا|استلمت|قبضت|وصلني|دخل|ايراد|ايرادات|ربحت|كسبت|بعت");
const EXPENSE = words("دفعت|دفعنا|اشتريت|اشترينا|صرفت|انفقت|سددت|مصروف|شراء|فاتورة");

/** The currency a note names that the core parser does not know. */
function namedCurrency(text: string, fallback: string): string | null {
  if (/₪/.test(text) || /(?<![\p{L}\p{N}])(?:ILS|NIS)(?![\p{L}])/iu.test(text) || words("شيكل|شيكلا|شواكل|شيقل|شيقلا|شواقل").test(text)) return "ILS";
  if (words("دولار|دولارا|دولارات").test(text)) return "USD";
  if (words("يورو").test(text)) return "EUR";
  if (/(?<![\p{L}\p{N}])JOD(?![\p{L}])/iu.test(text)) return "JOD";
  // Several countries have a dinar: a workspace that keeps its books in one means that one.
  if (words("دينار|دينارا|دنانير").test(text)) return ["KWD", "IQD", "BHD", "LYD", "TND", "DZD"].includes(fallback) ? fallback : "JOD";
  return null;
}

const CURRENCY_CODES = new RegExp(`\\b(?:${[...COMMON_CURRENCIES, "NIS", "JOD"].join("|")})\\b`, "g");

/** The note as the core parser reads it: "15 ألف" and "15 ألفاً" are 15 thousand. */
const coreText = (plain: string) =>
  plain.replace(/(\d)\s*(?:الفا?|الاف)(?![\p{L}])/gu, "$1 thousand").replace(/(\d)\s*(?:مليونا?|ملايين)(?![\p{L}])/gu, "$1 million");

/** What the note mentions that `parsed` does not include: another amount, or a day in words. */
export const unreadInNote = (text: string, parsed: ParsedEntry) => unreadParts(coreText(plainArabic(text)), parsed);

/** `parseEntry`, for Arabic notes too. */
export function parseEntryText(text: string, options: Parameters<typeof parseEntry>[1]): ParsedEntry {
  const plain = plainArabic(text);
  const fallback = options.defaultCurrency ?? "BDT";
  const arabic = hasArabic(text);
  const input = coreText(plain);
  const parsed = parseEntry(input, {
    ...options,
    defaultCurrency: namedCurrency(plain, fallback) ?? fallback,
    currencyOf: (mark) => namedCurrency(mark, fallback),
  });
  parsed.description = text.trim();
  // "4500 ILS": the code beside the amount is not who was paid.
  if (parsed.merchant && parsed.merchant.replace(CURRENCY_CODES, "").trim() !== parsed.merchant)
    parsed.merchant = parseEntry(input.replace(CURRENCY_CODES, " "), options).merchant;
  if (!arabic) return parsed;

  const income = INCOME.test(plain);
  const expense = EXPENSE.test(plain);
  const read = (type: ParsedEntry["type"], direction: Direction, confidence: number) => {
    parsed.type = type;
    parsed.direction = direction;
    parsed.confidence.type = confidence;
  };
  if (LOAN_GIVEN.test(plain)) read("loan", "out", 0.85);
  else if (LOAN_TAKEN.test(plain)) read("loan", "in", 0.85);
  else if (TRANSFER.test(plain)) read("transfer", "out", 0.75);
  else if (REFUND.test(plain)) read("refund", "in", 0.8);
  else if (income && expense) read("expense", "out", 0.5);
  else if (income) read("income", "in", 0.85);
  else if (expense) read("expense", "out", 0.9);

  if (parsed.dateSource === "default") {
    const relative = (days: number, confidence: number) => {
      const day = new Date(`${options.today}T00:00:00Z`);
      day.setUTCDate(day.getUTCDate() + days);
      parsed.date = day.toISOString().slice(0, 10) as Day;
      parsed.dateSource = "relative";
      parsed.confidence.date = confidence;
    };
    if (/(?<!\p{L})(?:اول امس|اول من امس)(?!\p{L})/u.test(plain)) relative(-2, 0.95);
    else if (words("امس|بارحة|مبارح").test(plain)) relative(-1, 0.95);
    else if (/(?<!\p{L})اليوم(?!\p{L})/u.test(plain)) relative(0, 0.98);
  }
  parsed.accountHint ??= words("نقدا|نقد|نقدي|كاش").test(plain)
    ? "cash"
    : words("بطاقة|بطاقتي").test(plain)
      ? "card"
      : words("بنك").test(plain)
        ? "bank"
        : null;

  const hint = parsed.type === "income" ? (words("راتب|راتبي|راتبا").test(plain) ? "Salary" : null) : (CATEGORIES.find(([p]) => p.test(plain))?.[1] ?? null);
  if (hint || parsed.type === "income") {
    parsed.categoryHint = hint;
    parsed.confidence.category = hint ? 0.8 : 0;
  }
  parsed.missing = parsed.missing.filter((field) => !(field === "account" && parsed.accountHint) && !(field === "category" && parsed.categoryHint));
  return parsed;
}

/** A question or a request to see something, not a statement of money moving. */
export const asksInArabic = (text: string) =>
  /؟/.test(text) || /^\s*(?:و)?(?:كم|ما|ماذا|متي|اين|لماذا|هل|كيف|اي|الي اين|من يدين|من دفعت|لمن|اعرض|اظهر|قارن)(?![\p{L}])/u.test(plainArabic(text));

// First match wins, as in core: narrower subjects before "income" and "spending".
const INTENTS: Array<[AskIntent, RegExp]> = [
  ["net_worth", /صافي (?:ال)?(?:ثروة|ثروت|قيمة)|صافي ما (?:ا|ن)ملك|ثروتي/],
  ["forecast", /نقد كاف|يكفي|توقع|سينفد|نهاية الشهر/],
  ["receivables", /يدين(?:ون)? ل|مستحقات(?:ي| لي| لنا)|لي عند/],
  ["liabilities", /ديون|قروض|(?<!\p{L})(?:ال)?قرض|(?<!\p{L})ادين(?!\p{L})|علي من مال/u],
  ["subscriptions", /اشتراك/],
  ["upcoming", /فواتير|فاتورة|مستحق|تجديد|يتجدد|المدفوعات القادمة/],
  ["budgets", /ميزاني/],
  ["goals", /(?<!\p{L})(?:ال)?(?:هدف|اهداف)/u],
  ["balance", /رصيد|ارصد|كم (?:معي|لدي|املك|عندي)/],
  ["compare", /قارن|مقارن|تغير/],
  ["top_merchants", /من دفعت|دفعت له|التجار/],
  ["top_categories", /اين (?:تذهب|يذهب|ذهبت)|فئات|تصنيفات|اكبر (?:المصروفات|المصاريف|النفقات)/],
  ["projects", /مشروع|مشاريع/],
  ["income", /(?<!\p{L})(?:ال)?دخل|ايراد|كسبت|راتب|ربحت/u],
  ["spending", /انفق|انفاق|صرفت|اصرف|مصروف|مصاريف|نفقات|تكلف|تكاليف|دفعت|دفعنا|ندفع|ادفع/],
  ["transactions", /معاملات|عمليات/],
];

const MONTHS: Array<[RegExp, string]> = [
  [words("كانون الثاني|يناير"), "January"],
  [words("شباط|فبراير"), "February"],
  [words("اذار|مارس"), "March"],
  [words("نيسان|ابريل"), "April"],
  [words("ايار|مايو"), "May"],
  [words("حزيران|يونيو"), "June"],
  [words("تموز|يوليو"), "July"],
  [words("اب|اغسطس"), "August"],
  [words("ايلول|سبتمبر"), "September"],
  [words("تشرين الاول|اكتوبر"), "October"],
  [words("تشرين الثاني|نوفمبر"), "November"],
  [words("كانون الاول|ديسمبر"), "December"],
];
const unitOf = (word: string) => (/^(?:يوم|ايام)/.test(word) ? "days" : /^(?:اسبوع|اسابيع)/.test(word) ? "weeks" : "months");
const UNIT = "(يوما|يوم|ايام|اسبوعا|اسبوع|اسابيع|شهرا|شهر|اشهر|شهور)";

/** The period of a question, in the English words the core parser resolves. */
function periodPhrase(text: string, intent: AskIntent): string {
  const ahead =
    new RegExp(`(?:خلال|بعد) (?:ال ?)?(\\d{1,3}) ${UNIT}`, "u").exec(text) ?? new RegExp(`(\\d{1,3}) ${UNIT} (?:ال)?(?:قادمة|مقبلة)`, "u").exec(text);
  if (ahead) return `next ${ahead[1]} ${unitOf(ahead[2] as string)}`;
  if (/الثلاثين يوما/.test(text)) return "next 30 days";
  const back = new RegExp(`اخر (?:ال ?)?(\\d{1,3}) ${UNIT}`, "u").exec(text);
  if (back) return `last ${back[1]} ${unitOf(back[2] as string)}`;
  // "This month against last month" is about this month; the comparison finds the other side itself.
  if (/الشهر (?:الماضي|السابق)/.test(text)) return intent === "compare" ? "this month" : "last month";
  if (/هذا الشهر|الشهر الحالي/.test(text)) return "this month";
  if (/الاسبوع (?:الماضي|السابق)/.test(text)) return "last week";
  if (/هذا الاسبوع|الاسبوع الحالي/.test(text)) return "this week";
  if (/(?:السنة|العام) (?:الماضي|السابق)/.test(text)) return "last year";
  if (/هذه السنة|هذا العام|السنة الحالية/.test(text)) return "this year";
  if (words("امس|بارحة").test(text)) return "yesterday";
  if (/(?<!\p{L})اليوم(?!\p{L})/u.test(text)) return "today";
  const month = MONTHS.find(([pattern]) => pattern.test(text))?.[1];
  return month ? `${month} ${/\b20\d{2}\b/.exec(text)?.[0] ?? ""}` : "";
}

/** `parseQuestion`, for Arabic questions too. */
export function parseQuestionText(text: string, today: Day): ParsedQuestion {
  const core = parseQuestion(text, today);
  if (!hasArabic(text)) return core;
  const plain = plainArabic(text);
  const intent = INTENTS.find(([, pattern]) => pattern.test(plain))?.[0] ?? core.intent;
  const period = parseQuestion(periodPhrase(plain, intent), today);
  const categoryHint = CATEGORIES.find(([pattern]) => pattern.test(plain))?.[1] ?? core.categoryHint;
  return {
    ...core,
    intent: intent === "unknown" && categoryHint ? "spending" : intent,
    range: period.range,
    rangeLabel: period.rangeLabel,
    rangeExplicit: period.rangeExplicit,
    horizonDays: period.horizonDays,
    categoryHint,
  };
}
