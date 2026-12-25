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
  help: "اسألني عن أموالك: كم صرفت وكم دخل لك، وأين ذهبت أموالك، وأرصدتك، وصافي ما تملك، والفواتير القادمة، والاشتراكات، والميزانيات، والمال المتوقّع، والديون التي لك أو عليك، والأهداف. وفي دفتر العمل اسألني عن المشاريع أيضاً. جرّب أحد الأسئلة أدناه.",

  suggestions: {
    personal: ["كم صرفت هذا الشهر؟", "أين تذهب أموالي؟", "ما الفواتير القادمة؟", "ما صافي ما أملك؟", "هل يكفي مالي هذا الشهر؟"],
    business: ["كم صرفت هذا الشهر؟", "أي المشاريع تربح؟", "ما الفواتير القادمة خلال 30 يوماً؟", "كم لي عند الناس؟", "كم ندفع لأدوات الذكاء الاصطناعي؟"],
  },

  followUps: {
    spending: ["أين تذهب أموالي؟", "قارن بالشهر الماضي", "اعرض أكبر المعاملات"],
    income: ["قارن بالشهر الماضي", "كم صرفت هذا الشهر؟"],
    top_categories: ["قارن بالشهر الماضي", "لمن دفعت أكثر؟"],
    top_merchants: ["أين تذهب أموالي؟", "كم أدفع على الاشتراكات؟"],
    compare: ["أين تذهب أموالي؟", "هل تجاوزتُ الميزانية؟"],
    balance: ["هل يكفي مالي هذا الشهر؟", "ما صافي ما أملك؟"],
    net_worth: ["ما ديوني؟", "كم لي عند الناس؟"],
    upcoming: ["هل يكفي مالي هذا الشهر؟", "كم أدفع على الاشتراكات؟"],
    subscriptions: ["ما التجديدات القريبة؟", "أين تذهب أموالي؟"],
    budgets: ["أين تذهب أموالي؟", "قارن بالشهر الماضي"],
    forecast: ["ما الفواتير القادمة؟", "ما أرصدتي؟"],
    receivables: ["ما ديوني؟", "ما صافي ما أملك؟"],
    liabilities: ["كم لي عند الناس؟", "ما الفواتير القادمة؟"],
    goals: ["ما صافي ما أملك؟", "كم صرفت هذا الشهر؟"],
    projects: ["ما الفواتير القادمة خلال 30 يوماً؟", "كم لي عند الناس؟"],
    transactions: ["أين تذهب أموالي؟", "كم صرفت هذا الشهر؟"],
  } as Record<string, string[]>,

  /** Words that answer yes / no to suggestions, in Arabic. */
  yes: ["نعم", "أكِّد", "أكدها", "تأكيد", "موافق", "أوافق", "تمام", "احفظ", "احفظها", "احفظه"],
  no: ["لا", "إلغاء", "ألغِ", "ألغها", "تجاهل", "تجاهلها", "دعه", "دعها"],
  filler: ["من", "فضلك", "شكراً", "حسناً", "الآن", "كلها", "الكل", "كل", "شيء"],

  cardFallback: 'هذا ما جهّزته. اضغط تأكيد، أو اكتب "نعم" للحفظ.',
  entrySaved: (title: string, summary: string) => `${title}: ${summary}. اضغط تأكيد، أو اكتب "نعم" للحفظ.`,
  entryMissing: (text: string) => `لأسجّل ذلك أحتاج إلى معرفة: ${text}`,
  discarded: "حسناً، لم يُحفظ شيء.",
  nothingToSave: "لا يوجد شيء لحفظه.",
  saved: (list: string) => `تم الحفظ: ${list}.`,
  notSaved: (list: string) => `لم يُحفظ: ${list}.`,

  remembered: (text: string) => `سأتذكّر: «${text}». يمكنك رؤية ما أتذكّره وحذفه من الإعدادات ← الذكاء الاصطناعي.`,
  alreadyRemembered: "أتذكّر هذا من قبل.",

  noSpending: (period: string) => `لم تسجّل أي مصروف ${period} حتى الآن.`,
  topSpending: (period: string, list: string) => `أكثر ما صرفت عليه ${period}: ${list}.`,
  noPayments: (period: string) => `لم تسجّل أي دفعة ${period} حتى الآن.`,
  topPayees: (period: string, list: string) => `أكثر من دفعت لهم ${period}: ${list}.`,

  spendingLine: (scoped: boolean, total: string, scope: string, period: string, count: number) =>
    scoped ? `صرفت ${total} على ${scope} ${period} (${txCount(count)})` : `صرفت ${total} ${period} (${txCount(count)})`,
  incomeLine: (scoped: boolean, total: string, scope: string, period: string, count: number) =>
    scoped ? `دخل لك ${total} من ${scope} ${period} (${txCount(count)})` : `دخل لك ${total} ${period} (${txCount(count)})`,
  largest: (payee: string, amount: string, date: string) => ` أكبر معاملة: ${payee}، ${amount} في ${date}.`,
  payeeFallback: "دفعة",
  spendingNote: " هذا بدون التحويل بين حساباتك وسداد الديون والاستثمار.",

  compare: (period: string, expenses: string, from: string, to: string, prev: string, change: string, income: string, prevIncome: string) =>
    `صرفت ${period} ${expenses}، وكان ${prev} في الفترة (${from} – ${to})${change}. دخلك ${income}، وكان ${prevIncome}.`,
  compareChange: (pct: number) => ` (${pct > 0 ? `زاد ${pct}%` : `نقص ${Math.abs(pct)}%`})`,

  namedBalance: (name: string, balance: string) => `رصيدك الآن في ${name}: ${balance}.`,
  totalBalance: (cash: string) => `معك الآن ${cash} في البنك والمحافظ والنقد معاً.`,

  netWorth: (net: string, change: string, assets: string, liabilities: string) => `صافي ما تملك ${net}${change}: تملك ${assets} وعليك ${liabilities}.`,
  netWorthChange: (change: string) => ` (الفرق عن الشهر الماضي ${change})`,
  netWorthIncomplete: (count: number) => ` الحساب ناقص، وتوجد ملاحظات (${count}). راجع صفحة «صافي ما تملك».`,

  noUpcoming: (days: number) => `لا توجد دفعات قادمة خلال ${days} ${dayUnit(days)}.`,
  upcoming: (count: number, days: number, total: string) => `عليك دفعات مجموعها ${total} خلال ${days} ${dayUnit(days)} (عددها ${count}).`,
  upcomingNext: (list: string) => ` التالي: ${list}.`,
  upcomingOverdue: (count: number, names: string) => ` دفعات متأخرة لم تسجّل أنك دفعتها (${count}): ${names}.`,

  noSubscriptions: "لم تضف أي اشتراك بعد. أضف اشتراكاتك من صفحة الاشتراكات.",
  subscriptions: (active: number, monthly: string, annual: string, top: string, renewCount: number, renewTotal: string) =>
    `عدد اشتراكاتك: ${active}. تدفع عليها ${monthly} في الشهر (${annual} في السنة). الأغلى: ${top}. ما سيتجدد خلال 30 يوماً: ${renewCount}، بمجموع ${renewTotal}.`,

  noBudgets: "لم تضف أي ميزانية بعد. أضف واحدة من صفحة الميزانيات.",
  budgets: (inEffect: number, over: number, warning: number, onTrack: number) =>
    `عدد ميزانياتك: ${inEffect}. تجاوزت الحد: ${over}، اقتربت من الحد: ${warning}، ضمن الحد: ${onTrack}.`,
  budgetsOver: (list: string) => ` تجاوزت الحد: ${list}.`,
  budgetsClose: (list: string) => ` اقتربت من الحد: ${list}.`,

  forecast: (start: string, end: string, days: number, lowest: string, date: string) =>
    `هذا حساب تقريبي. معك الآن ${start}، وقد يصبح حوالي ${end} بعد ${days} ${dayUnit(days)}. أقل مبلغ قد تصل إليه ${lowest} في ${date}.`,
  forecastBelow: (threshold: string) => ` انتبه: قد يقل مالك عن أقل مبلغ تريد أن يبقى معك (${threshold}).`,

  noReceivables: "لا يوجد لك دين عند أحد الآن.",
  receivables: (outstanding: string, overdueAmount: string, overdueCount: number, list: string) =>
    `لك عند الناس ${outstanding}${overdueCount ? `، منها ${overdueAmount} تأخر سدادها (عددها ${overdueCount})` : ""}: ${list}.`,
  overdueDays: (days: number) => ` (متأخر ${days} ${dayUnit(days)})`,

  noLiabilities: "لم تسجّل أي دين عليك.",
  liabilities: (outstanding: string, list: string) => `عليك للناس ${outstanding}: ${list}.`,

  noGoals: "ليس لديك أهداف الآن. أضف هدفاً من صفحة الأهداف.",
  goals: (count: number, list: string) => `أهدافك (${count}): ${list}.`,
  goalBehind: " — متأخر",

  projectsNeedBusiness: "المشاريع موجودة في دفتر العمل. انتقل إليه ثم اسألني عنها.",
  thisYear: "هذا العام",
  noProjects: "لم أجد مشاريع.",
  singleProject: (heading: string, name: string, revenue: string, cost: string, net: string) =>
    `${heading} ${name}: الإيرادات ${revenue}، والتكلفة ${cost}، والباقي ${net}.`,
  projectsSplit: (heading: string, earning: string, losing: string) =>
    `${heading}، مشاريع ربحت: ${earning}. مشاريع خسرت: ${losing}. الباقي هو الإيرادات ناقص التكلفة.`,
  none: "لا شيء",

  noTransactions: "لم أجد معاملات في هذه الفترة.",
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
    refund: "مبلغ رجع",
    adjustment: "تصحيح رصيد",
    investment: "استثمار",
    asset_purchase: "شراء ممتلكات",
    debt_payment: "سداد دين",
    loan: "قرض",
    equity: "مال صاحب العمل",
  } as Record<string, string>,
  accountKinds: {
    bank: "حساب بنكي",
    cash: "نقد",
    mobile_wallet: "محفظة إلكترونية",
    card: "بطاقة",
    digital_wallet: "محفظة على الإنترنت",
    payment_processor: "خدمة استقبال مدفوعات",
    savings: "توفير",
    loan: "قرض",
    other: "أخرى",
    crypto_wallet: "محفظة عملات رقمية",
  } as Record<string, string>,
  frequencies: {
    weekly: "كل أسبوع",
    monthly: "كل شهر",
    quarterly: "كل 3 أشهر",
    half_yearly: "كل 6 أشهر",
    yearly: "كل سنة",
    once: "مرة واحدة",
  } as Record<string, string>,
  cycles: { monthly: "شهر", quarterly: "3 أشهر", half_yearly: "6 أشهر", yearly: "سنة" } as Record<string, string>,
  periods: { monthly: "كل شهر", quarterly: "كل 3 أشهر", yearly: "كل سنة", total: "للمدة كلها" } as Record<string, string>,
  fields: { merchant: "المتجر أو الشخص", description: "الوصف", reference: "رقم العملية" } as Record<string, string>,
  operators: { contains: "يحتوي على", equals: "يساوي", starts_with: "يبدأ بـ" } as Record<string, string>,
  yes: "نعم",
  no: "لا",
  none: "لا يوجد",
  uncategorized: "بلا تصنيف",
  uncategorizedWarning: "لم تحدد التصنيف، فستُسجّل بلا تصنيف",
  futureDated: (date: string) => `التاريخ لم يأتِ بعد (${date})`,
  otherCurrency: (code: string, currency: string, account: string) =>
    `المبلغ بعملة ${code}، وحساب ${account} بعملة ${currency}. سنحسبه بسعر الصرف المحفوظ لديك`,
  possibleDuplicate: (what: string, amount: string, date: string) => `قد تكون مسجّلة من قبل: ${what} ${amount} بتاريخ ${date}`,
  unnamedTransaction: "معاملة",
  balancesMove: "هذه المعاملة مسجّلة، وتغيير المبلغ سيغيّر الأرصدة",
  voidBalances: "ستعود الأرصدة كما كانت قبلها",
  ruleFuture: "تعمل على المعاملات الجديدة من الآن",
  invoiceOwedNoAccount: "لم نسجّل من أي حساب خرج المال. اذكر الحساب إذا أردت تسجيله",
  rule: { category: "تصنيف", project: "مشروع", account: "حساب", type: "نوع" } as Record<string, string>,
  change: "تعديل معاملة",
  voidTitle: "إلغاء معاملة",
  categoryTitle: "إضافة تصنيف",
  accountTitle: "إضافة حساب",
  projectTitle: "إضافة مشروع",
  subscriptionTitle: "إضافة اشتراك",
  incomeScheduled: "إضافة دخل متوقّع",
  billScheduled: "إضافة دفعة ثابتة",
  budgetTitle: "إضافة ميزانية",
  goalTitle: "إضافة هدف",
  ruleTitle: "إضافة قاعدة",
  invoiceTitle: "تسجيل فاتورة غير مدفوعة",
  receivableTitle: "تسجيل دين لك",
  liabilityTitle: "تسجيل دين عليك",
  recordTitle: (type: string) => `تسجيل ${type}`,
  changeTitleAmountLabels: {
    Amount: "المبلغ",
    Account: "الحساب",
    Date: "التاريخ",
    Merchant: "المتجر أو الشخص",
    Category: "التصنيف",
    Project: "المشروع",
    Description: "الوصف",
    Notes: "ملاحظات",
    Reference: "رقم العملية",
  } as Record<string, string>,
};

/** Arabic for the labels the query layer puts beside answers (facts and sources). Unknown labels, such as names, pass through. */
export function arQueryLabel(label: string): string {
  const fixed: Record<string, string> = {
    Income: "الدخل",
    Spending: "المصروف",
    Net: "الباقي",
    Transactions: "المعاملات",
    Change: "الفرق",
    "Cash on hand": "المال المتوفر الآن",
    Accounts: "الحسابات",
    "Net worth": "صافي ما تملك",
    Assets: "ممتلكات",
    Liabilities: "الديون",
    Incomplete: "ناقص",
    "Active subscriptions": "الاشتراكات الحالية",
    "Per month": "في الشهر",
    "Per year": "في السنة",
    Subscriptions: "الاشتراكات",
    Budgets: "الميزانيات",
    estimate: "تقريبي",
    "Cash today": "المال المتوفر اليوم",
    "Scheduled out": "الدفعات القادمة",
    "Cash forecast (estimate)": "المال المتوقّع (تقريبي)",
    "Upcoming payments": "الدفعات القادمة",
    "Owed to you": "لك عند الناس",
    Receivables: "ديون لك",
    "You owe": "عليك للناس",
    Goals: "الأهداف",
    Revenue: "الإيرادات",
    Cost: "التكلفة",
  };
  if (fixed[label]) return fixed[label];
  const text = label
    .replace(/^Spent · /, "صرفت · ")
    .replace(/^Earned · /, "دخل لك · ")
    .replace(/^Spending /, "المصروف ")
    .replace(/^Income /, "الدخل ")
    .replace(/^Transactions /, "المعاملات ")
    .replace(/^Due in (\d+) days$/, (_, n: string) => `عليك دفعه خلال ${n} ${dayUnit(Number(n))}`)
    .replace(/^In (\d+) days$/, (_, n: string) => `خلال ${n} ${dayUnit(Number(n))}`)
    .replace(/(^|· )All spending(?=$|, )/, "$1كل المصروف")
    .replace(/(^|· )All income(?=$|, )/, "$1كل الدخل")
    .replace(/^Overdue \((\d+)\)$/, "متأخر ($1)")
    .replace(/^Lowest \((.+)\)$/, "أقل مبلغ ($1)")
    .replace(/ · net$/, " · الباقي")
    .replace(/ matching transactions$/, " من المعاملات");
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
      .replace(/\/mo$/, " في الشهر")
      .replace(/^(\d+) warnings?$/, "ملاحظات: $1"),
  );
}

/** Text of a finished built-in answer: amounts keep their signs, missing rates are said in Arabic. */
export const arAnswer = (text: string) => keepSigns(noRate(text));

export function arWarning(text: string): string {
  return text.replace(/^No exchange rate for: (.+); not included in totals\.$/, "لا يوجد سعر صرف لـ: $1، لذلك لم نحسبها في المجموع.");
}

/** Why a suggestion could not be prepared or saved. The English is written for the model; a person reads this. */
export function arActionError(text: string): string {
  const names = (list: string) => (list === "none yet" || list === "none" ? "لا يوجد بعد" : list);
  const rules: Array<[RegExp, (m: string[]) => string]> = [
    [/^Which \w+\? The accounts are: (.+)\. Ask the user if it isn't clear\.$/s, (m) => `من أي حساب؟ حساباتك: ${names(m[1] as string)}.`],
    [/^"(.+)" matches several accounts \((.+)\)\. Ask which one\.$/s, (m) => `يوجد أكثر من حساب يشبه «${m[1]}» (${m[2]}). أي حساب تقصد؟`],
    [
      /^No account called "(.+)"\. The accounts are: (.+)\. Propose create_account if the user wants a new one\.$/s,
      (m) => `لا يوجد حساب باسم «${m[1]}». حساباتك: ${names(m[2] as string)}.`,
    ],
    [/^Needs “(.+)” first, which wasn't saved$/s, (m) => `يجب حفظ «${m[1]}» أولاً، ولم يُحفظ بعد`],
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
  return voided ? `أُلغيت: ${text}` : text;
}
