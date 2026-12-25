/**
 * Arabic (ar-PS) replies of the built-in copilot. Used when the user's saved
 * locale is ar-PS or they write in Arabic script. English and Bangla replies
 * stay in copilot.service.ts. Glossary: docs/arabic-glossary.md.
 */

import { TYPE_LABELS } from "@financeos/core";
import { translateErrorMessage } from "../../i18n/errors.ar.js";

/** Modern Standard Arabic in Arabic script, with Palestinian-friendly wording. */
export const AR_REPLY_RULE =
  "- Reply in Arabic (Arabic script, Modern Standard Arabic) when the user writes in Arabic or their saved language is Arabic (ar-PS), even if they wrote in English. Keep money amounts and names exactly as the tools give them.";

const MONTHS: Array<[string, string]> = [
  ["january", "كانون الثاني"],
  ["february", "شباط"],
  ["march", "آذار"],
  ["april", "نيسان"],
  ["may", "أيار"],
  ["june", "حزيران"],
  ["july", "تموز"],
  ["august", "آب"],
  ["september", "أيلول"],
  ["october", "تشرين الأول"],
  ["november", "تشرين الثاني"],
  ["december", "كانون الأول"],
];

const FIXED_PERIODS: Record<string, string> = {
  today: "اليوم",
  yesterday: "أمس",
  "last week": "الأسبوع الماضي",
  "this week": "هذا الأسبوع",
  "last month": "الشهر الماضي",
  "this month": "هذا الشهر",
  "last year": "السنة الماضية",
  "this year": "هذا العام",
};

/** "7 أيام", "30 يوماً": the noun that follows a number of days. */
const dayUnit = (days: number) => (days >= 3 && days <= 10 ? "أيام" : "يوماً");

/** A period label in Arabic: "this month" → "هذا الشهر", "March 2026" → "في آذار 2026". */
export function arPeriod(label: string): string {
  const fixed = FIXED_PERIODS[label];
  if (fixed) return fixed;
  const last = label.match(/^the last (\d+) (days|weeks|months)$/);
  if (last) {
    const count = Number(last[1]);
    const few = count >= 3 && count <= 10;
    const unit = last[2] === "days" ? dayUnit(count) : last[2] === "weeks" ? (few ? "أسابيع" : "أسبوعاً") : few ? "أشهر" : "شهراً";
    return `خلال آخر ${count} ${unit}`;
  }
  const month = label.toLowerCase().match(/^([a-z]+) (\d{4})$/);
  const name = MONTHS.find(([en]) => en === month?.[1])?.[1];
  if (month && name) return `في ${name} ${month[2]}`;
  return label;
}

/** A count of transactions with the right Arabic form. */
function txCount(n: number): string {
  if (n === 1) return "معاملة واحدة";
  if (n === 2) return "معاملتان";
  if (n <= 10) return `${n} معاملات`;
  return `${n} معاملة`;
}

export const AR = {
  help: "أستطيع الإجابة عن أسئلة حول سجلاتك: الإنفاق والدخل لأي فترة أو فئة، وإلى أين تذهب أموالك، والأرصدة، وصافي الثروة، والفواتير والتجديدات القادمة، والاشتراكات، والميزانيات، وتوقع النقد، والمستحقات والديون، والأهداف، وفي مساحة العمل التجارية المشاريع. جرّب أحد الاقتراحات أدناه.",

  suggestions: {
    personal: ["كم أنفقتُ هذا الشهر؟", "إلى أين تذهب أموالي؟", "ما الفواتير القادمة؟", "ما صافي ثروتي؟", "هل سيكون لدي نقد كافٍ هذا الشهر؟"],
    business: [
      "كم أنفقنا هذا الشهر؟",
      "أي المشاريع تحقق ربحاً؟",
      "ما المستحق خلال الثلاثين يوماً القادمة؟",
      "من يدين لنا بالمال؟",
      "كم ندفع مقابل أدوات الذكاء الاصطناعي؟",
    ],
  },

  followUps: {
    spending: ["إلى أين تذهب أموالي؟", "قارن بالشهر الماضي", "اعرض أكبر المعاملات"],
    income: ["قارن بالشهر الماضي", "كم أنفقتُ هذا الشهر؟"],
    top_categories: ["قارن بالشهر الماضي", "من دفعتُ له أكثر؟"],
    top_merchants: ["إلى أين تذهب أموالي؟", "كم أنفق على الاشتراكات؟"],
    compare: ["إلى أين تذهب أموالي؟", "هل تجاوزتُ الميزانية؟"],
    balance: ["هل سيكون لدي نقد كافٍ هذا الشهر؟", "ما صافي ثروتي؟"],
    net_worth: ["ما ديوني؟", "من يدين لي بالمال؟"],
    upcoming: ["هل سيكون لدي نقد كافٍ هذا الشهر؟", "كم أنفق على الاشتراكات؟"],
    subscriptions: ["ما التجديدات القريبة؟", "إلى أين تذهب أموالي؟"],
    budgets: ["إلى أين تذهب أموالي؟", "قارن بالشهر الماضي"],
    forecast: ["ما الفواتير القادمة؟", "ما أرصدتي؟"],
    receivables: ["ما ديوني؟", "ما صافي ثروتي؟"],
    liabilities: ["من يدين لي بالمال؟", "ما الفواتير القادمة؟"],
    goals: ["ما صافي ثروتي؟", "كم أنفقتُ هذا الشهر؟"],
    projects: ["ما المستحق خلال الثلاثين يوماً القادمة؟", "من يدين لنا بالمال؟"],
    transactions: ["إلى أين تذهب أموالي؟", "كم أنفقتُ هذا الشهر؟"],
  } as Record<string, string[]>,

  /** Words that answer yes / no to suggestions, in Arabic. */
  yes: ["نعم", "أكِّد", "أكدها", "تأكيد", "موافق", "أوافق", "تمام", "احفظ", "احفظها", "احفظه"],
  no: ["لا", "إلغاء", "ألغِ", "ألغها", "تجاهل", "تجاهلها", "دعه", "دعها"],
  filler: ["من", "فضلك", "شكراً", "حسناً", "الآن", "كلها", "الكل", "كل", "شيء"],

  cardFallback: 'هذا ما جهّزته. أكِّد أدناه، أو اكتب "نعم" للحفظ.',
  entrySaved: (title: string, summary: string) => `${title}: ${summary}. أكِّد أدناه، أو اكتب "نعم" للحفظ.`,
  entryMissing: (text: string) => `أحتاج إلى مزيد من المعلومات لتسجيل ذلك: ${text}`,
  discarded: "حسناً، لم يُحفظ شيء.",
  nothingToSave: "لم يكن هناك ما يُحفظ.",
  saved: (list: string) => `تم الحفظ: ${list}.`,
  notSaved: (list: string) => `لم يُحفظ: ${list}.`,

  remembered: (text: string) => `تم الحفظ: “${text}”. يمكنك رؤية الملاحظات وحذفها من الإعدادات ← الذكاء الاصطناعي.`,
  alreadyRemembered: "هذا محفوظ لدي من قبل.",

  noSpending: (period: string) => `لا يوجد إنفاق مسجّل ${period} حتى الآن.`,
  topSpending: (period: string, list: string) => `أكبر بنود الإنفاق ${period}: ${list}.`,
  noPayments: (period: string) => `لا توجد مدفوعات مسجّلة ${period} حتى الآن.`,
  topPayees: (period: string, list: string) => `دفعتَ أكثر مبلغ ${period} إلى: ${list}.`,

  spendingLine: (scoped: boolean, total: string, scope: string, period: string, count: number) =>
    scoped ? `أنفقتَ ${total} على ${scope} ${period}، عبر ${txCount(count)}` : `أنفقتَ ${total} ${period}، عبر ${txCount(count)}`,
  incomeLine: (scoped: boolean, total: string, scope: string, period: string, count: number) =>
    scoped ? `كسبتَ ${total} من ${scope} ${period}، عبر ${txCount(count)}` : `كسبتَ ${total} ${period}، عبر ${txCount(count)}`,
  largest: (payee: string, amount: string, date: string) => ` أكبر معاملة كانت ${payee} بمبلغ ${amount} في ${date}.`,
  payeeFallback: "دفعة",
  spendingNote: " لا تُحتسب التحويلات بين حساباتك، وسداد القروض والديون، والاستثمارات.",

  compare: (period: string, expenses: string, from: string, to: string, prev: string, change: string, income: string, prevIncome: string) =>
    `الإنفاق ${period} هو ${expenses}، مقابل ${prev} للفترة (${from} – ${to})${change}. الدخل ${income}، مقابل ${prevIncome}.`,
  compareChange: (pct: number) => ` (${pct > 0 ? `أعلى بنسبة ${pct}%` : `أقل بنسبة ${Math.abs(pct)}%`})`,

  namedBalance: (name: string, balance: string) => `الرصيد الحالي في ${name} هو ${balance}.`,
  totalBalance: (cash: string) => `لديك ${cash} في الحسابات البنكية والنقدية والمحافظ مجتمعةً الآن.`,

  netWorth: (net: string, change: string, assets: string, liabilities: string) =>
    `صافي ثروتك ${net}${change}: ${assets} أصولاً مطروحاً منها ${liabilities} التزامات.`,
  netWorthChange: (change: string) => ` (${change} منذ الشهر الماضي)`,
  netWorthIncomplete: (count: number) => ` البيانات غير مكتملة: ${count} تحذير (راجع صفحة صافي الثروة).`,

  noUpcoming: (days: number) => `لا توجد مدفوعات مستحقة خلال الـ${days} ${dayUnit(days)} القادمة.`,
  upcoming: (count: number, days: number, total: string) => `${count} مدفوعات مستحقة خلال الـ${days} ${dayUnit(days)} القادمة، بإجمالي ${total}.`,
  upcomingNext: (list: string) => ` التالي: ${list}.`,
  upcomingOverdue: (count: number, names: string) => ` ${count} متأخرة ولم تُسجَّل كمدفوعة: ${names}.`,

  noSubscriptions: "لا تتابع أي اشتراكات نشطة بعد. أضفها من صفحة الاشتراكات.",
  subscriptions: (active: number, monthly: string, annual: string, top: string, renewCount: number, renewTotal: string) =>
    `لديك ${active} اشتراكات نشطة تكلّف ${monthly} شهرياً (${annual} سنوياً). الأعلى شهرياً: ${top}. ${renewCount} منها سيتجدد خلال الثلاثين يوماً القادمة (${renewTotal}).`,

  noBudgets: "لم تُعدّ أي ميزانيات بعد. أضف واحدة من صفحة الميزانيات.",
  budgets: (inEffect: number, over: number, warning: number, onTrack: number) =>
    `من أصل ${inEffect} ميزانيات، ${over} تجاوزت الحد، و${warning} قريبة من الحد، و${onTrack} ضمن المسار.`,
  budgetsOver: (list: string) => ` تجاوزت: ${list}.`,
  budgetsClose: (list: string) => ` قريبة: ${list}.`,

  forecast: (start: string, end: string, days: number, lowest: string, date: string) =>
    `هذا تقدير. لديك ${start} الآن، ويُتوقع أن يصبح حوالي ${end} خلال ${days} ${dayUnit(days)}، وأدنى نقطة تقريباً ${lowest} في ${date}.`,
  forecastBelow: (threshold: string) => ` تحذير: قد ينخفض الرصيد دون حد النقد المنخفض (${threshold}).`,

  noReceivables: "لا أحد يدين لك بشيء حالياً.",
  receivables: (outstanding: string, overdueAmount: string, overdueCount: number, list: string) =>
    `إجمالي ما لك من مستحقات ${outstanding}${overdueCount ? `، منها ${overdueAmount} متأخرة (${overdueCount})` : ""}: ${list}.`,
  overdueDays: (days: number) => ` (متأخر ${days} ${dayUnit(days)})`,

  noLiabilities: "لا تتابع أي ديون.",
  liabilities: (outstanding: string, list: string) => `إجمالي ديونك ${outstanding}: ${list}.`,

  noGoals: "ليس لديك أهداف نشطة. أضف هدفاً من صفحة الأهداف.",
  goals: (count: number, list: string) => `لديك ${count} أهداف نشطة: ${list}.`,
  goalBehind: " — متأخر",

  projectsNeedBusiness: "تُدار المشاريع في مساحات العمل التجارية. انتقل إلى مساحة عمل شركتك للاستفسار عنها.",
  thisYear: "هذا العام",
  noProjects: "لم يُعثر على مشاريع.",
  singleProject: (heading: string, name: string, revenue: string, cost: string, net: string) =>
    `${heading} ${name}: الإيرادات ${revenue}، والتكاليف ${cost}، والصافي ${net}.`,
  projectsSplit: (heading: string, earning: string, losing: string) => `${heading} تحقق ربحاً: ${earning}. وفي خسارة: ${losing}. الصافي = الإيرادات − التكاليف.`,
  none: "لا شيء",

  noTransactions: "لم يُعثر على معاملات لتلك الفترة.",
  transactions: (list: string) => `آخر المعاملات: ${list}.`,
};

/** Language of action cards (titles, summaries, labels, warnings). */
export type CardLang = "en" | "ar";

/** Action card wording. English cards keep their original text in copilot.actions.ts. */
export const AR_CARD = {
  types: {
    expense: "مصروف",
    income: "دخل",
    transfer: "تحويل",
    refund: "استرداد",
    adjustment: "تسوية",
    investment: "استثمار",
    asset_purchase: "شراء أصل",
    debt_payment: "سداد دين",
    loan: "قرض",
    equity: "حقوق ملكية",
  } as Record<string, string>,
  accountKinds: {
    bank: "حساب بنكي",
    cash: "نقد",
    mobile_wallet: "محفظة إلكترونية",
    card: "بطاقة",
    digital_wallet: "محفظة رقمية",
    payment_processor: "معالج دفع",
    savings: "ادخار",
    loan: "قرض",
    other: "أخرى",
    crypto_wallet: "محفظة عملات رقمية",
  } as Record<string, string>,
  frequencies: {
    weekly: "أسبوعياً",
    monthly: "شهرياً",
    quarterly: "ربع سنوي",
    half_yearly: "نصف سنوي",
    yearly: "سنوياً",
    once: "مرة واحدة",
  } as Record<string, string>,
  cycles: { monthly: "شهر", quarterly: "ربع سنة", half_yearly: "6 أشهر", yearly: "سنة" } as Record<string, string>,
  periods: { monthly: "شهرياً", quarterly: "ربع سنوياً", yearly: "سنوياً", total: "إجمالاً" } as Record<string, string>,
  fields: { merchant: "التاجر", description: "الوصف", reference: "المرجع" } as Record<string, string>,
  operators: { contains: "يحتوي على", equals: "يساوي", starts_with: "يبدأ بـ" } as Record<string, string>,
  yes: "نعم",
  no: "لا",
  none: "لا يوجد",
  uncategorized: "بدون فئة",
  uncategorizedWarning: "بلا فئة: ستبقى دون تصنيف",
  futureDated: (date: string) => `بتاريخ مستقبلي (${date})`,
  otherCurrency: (code: string, currency: string, account: string) => `بعملة ${code}؛ المبلغ ${currency} المخصوم من ${account} يُحوَّل بسعر الصرف المحفوظ لديك`,
  possibleDuplicate: (what: string, amount: string, date: string) => `ربما سُجّلت من قبل: ${what} ${amount} بتاريخ ${date}`,
  unnamedTransaction: "معاملة",
  balancesMove: "تغيير مبلغ مُرحَّل: الأرصدة ستتحرك",
  voidBalances: "ستعود الأرصدة كما لو لم تحدث",
  ruleFuture: "يُطبَّق على المعاملات المسجّلة من الآن فصاعداً",
  invoiceOwedNoAccount: "لم يُسجَّل خروج المال من حساب؛ حدّد الحساب المطلوب ضمه",
  rule: { category: "فئة", project: "مشروع", account: "حساب", type: "نوع" } as Record<string, string>,
  change: "تعديل معاملة",
  voidTitle: "إبطال معاملة",
  categoryTitle: "إنشاء فئة",
  accountTitle: "إضافة حساب",
  projectTitle: "إنشاء مشروع",
  subscriptionTitle: "تتبّع اشتراك",
  incomeScheduled: "جدولة دخل متوقع",
  billScheduled: "جدولة فاتورة متكررة",
  budgetTitle: "تحديد ميزانية",
  goalTitle: "تحديد هدف",
  ruleTitle: "إضافة قاعدة",
  invoiceTitle: "تسجيل فاتورة غير مدفوعة",
  receivableTitle: "تسجيل مبلغ مستحق لك",
  liabilityTitle: "تسجيل مبلغ عليك",
  recordTitle: (type: string) => `تسجيل ${type}`,
  changeTitleAmountLabels: {
    Amount: "المبلغ",
    Account: "الحساب",
    Date: "التاريخ",
    Merchant: "التاجر",
    Category: "الفئة",
    Project: "المشروع",
    Description: "الوصف",
    Notes: "ملاحظات",
    Reference: "المرجع",
  } as Record<string, string>,
};

/** Arabic for the labels the query layer puts beside answers (facts and sources). Unknown labels, such as names, pass through. */
export function arQueryLabel(label: string): string {
  const fixed: Record<string, string> = {
    Income: "الدخل",
    Spending: "الإنفاق",
    Net: "الصافي",
    Transactions: "المعاملات",
    Change: "التغيير",
    "Cash on hand": "النقد المتاح",
    Accounts: "الحسابات",
    "Net worth": "صافي الثروة",
    Assets: "الأصول",
    Liabilities: "الالتزامات",
    Incomplete: "غير مكتمل",
    "Active subscriptions": "الاشتراكات النشطة",
    "Per month": "شهرياً",
    "Per year": "سنوياً",
    Subscriptions: "الاشتراكات",
    Budgets: "الميزانيات",
    estimate: "تقدير",
    "Cash today": "النقد اليوم",
    "Scheduled out": "المدفوعات المجدولة",
    "Cash forecast (estimate)": "توقع النقد (تقدير)",
    "Upcoming payments": "المدفوعات القادمة",
    "Owed to you": "مستحق لك",
    Receivables: "المستحقات لك",
    "You owe": "عليك",
    Goals: "الأهداف",
    Revenue: "الإيرادات",
    Cost: "التكلفة",
  };
  if (fixed[label]) return fixed[label];
  const text = label
    .replace(/^Spent · /, "أنفقت · ")
    .replace(/^Earned · /, "كسبت · ")
    .replace(/^Spending /, "الإنفاق ")
    .replace(/^Income /, "الدخل ")
    .replace(/^Transactions /, "المعاملات ")
    .replace(/^Due in (\d+) days$/, (_, n: string) => `مستحق خلال ${n} ${dayUnit(Number(n))}`)
    .replace(/^In (\d+) days$/, (_, n: string) => `خلال ${n} ${dayUnit(Number(n))}`)
    .replace(/(^|· )All spending(?=$|, )/, "$1كل الإنفاق")
    .replace(/(^|· )All income(?=$|, )/, "$1كل الدخل")
    .replace(/^Overdue \((\d+)\)$/, "متأخر ($1)")
    .replace(/^Lowest \((.+)\)$/, "الأدنى ($1)")
    .replace(/ · net$/, " · صافي")
    .replace(/ matching transactions$/, " معاملة مطابقة");
  return text;
}

/** A leading sign has no direction of its own, so right-to-left text would move it behind the number. */
const keepSigns = (text: string) => text.replace(/(^|[\s(])([+\-−])(?=[^\s\d]{0,4}\d)/g, "$1\u200E$2");
const noRate = (text: string) => text.replaceAll("unknown (no exchange rate)", "غير معروف (لا يوجد سعر صرف)");

/** The value beside a label: amounts as they are, the few English words around them in Arabic. */
export function arFactValue(value: string): string {
  return keepSigns(
    noRate(value)
      .replace(/^(.+) of (.+ · -?[\d.]+%)$/, "$1 من $2")
      .replace(/\/mo$/, " شهرياً")
      .replace(/^(\d+) warnings?$/, "التحذيرات: $1"),
  );
}

/** Text of a finished built-in answer: amounts keep their signs, missing rates are said in Arabic. */
export const arAnswer = (text: string) => keepSigns(noRate(text));

export function arWarning(text: string): string {
  return text.replace(/^No exchange rate for: (.+); not included in totals\.$/, "لا يوجد سعر صرف لـ: $1؛ لم تدخل في الإجمالي.");
}

/** Why a suggestion could not be prepared or saved. The English is written for the model; a person reads this. */
export function arActionError(text: string): string {
  const names = (list: string) => (list === "none yet" || list === "none" ? "لا يوجد بعد" : list);
  const rules: Array<[RegExp, (m: string[]) => string]> = [
    [/^Which \w+\? The accounts are: (.+)\. Ask the user if it isn't clear\.$/s, (m) => `من أي حساب؟ حساباتك: ${names(m[1] as string)}.`],
    [/^"(.+)" matches several accounts \((.+)\)\. Ask which one\.$/s, (m) => `«${m[1]}» يطابق أكثر من حساب (${m[2]}). حدّد أيها.`],
    [
      /^No account called "(.+)"\. The accounts are: (.+)\. Propose create_account if the user wants a new one\.$/s,
      (m) => `لا يوجد حساب باسم «${m[1]}». حساباتك: ${names(m[2] as string)}.`,
    ],
    [/^Needs “(.+)” first, which wasn't saved$/s, (m) => `يحتاج أولاً إلى «${m[1]}» الذي لم يُحفظ`],
  ];
  for (const [pattern, render] of rules) {
    const match = pattern.exec(text);
    if (match) return render(match as unknown as string[]);
  }
  return translateErrorMessage(text, "ar-PS");
}

/** The link on a saved card: "Expense ৳250.00" → "مصروف ৳250.00". Other labels are the record's own name. */
export function arResultLabel(kind: string, label: string): string {
  if (!/^(record|update|void)_transaction$/.test(kind)) return label;
  const voided = label.startsWith("Voided ");
  const rest = voided ? label.slice(7) : label;
  const type = Object.entries(TYPE_LABELS).find(([, name]) => rest.startsWith(`${name} `));
  const text = type ? `${AR_CARD.types[type[0]] ?? type[1]}${rest.slice(type[1].length)}` : rest;
  return voided ? `أُبطلت: ${text}` : text;
}
