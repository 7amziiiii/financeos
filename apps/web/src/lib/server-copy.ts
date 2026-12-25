import type { Locale } from "./i18n";

// Built-in English sentences from @financeos/core. For plan text: An admin can rewrite it, so only
// an exact built-in sentence is translated; anything else shows as they wrote it.
const ARABIC: Record<string, string> = {
  "Your own money, tracked properly.": "اعرف أين يذهب مالك.",
  "For freelancers and busy households.": "لمن يعمل لحسابه وللعائلات.",
  "For small companies and their accountants.": "للمحلات والشركات الصغيرة ومحاسبيها.",
  "Personal and business workspace": "دفتر لمالك الشخصي ودفتر لعملك",
  "Unlimited transactions": "سجّل أي عدد من المعاملات",
  "Receipts and invoices (250 MB)": "الإيصالات والفواتير (250 ميغابايت)",
  "50 AI credits a month": "50 وحدة للذكاء الاصطناعي كل شهر",
  "5 workspaces, 5 people each": "5 دفاتر، و5 أشخاص في كل دفتر",
  "1,000 AI credits a month": "1,000 وحدة للذكاء الاصطناعي كل شهر",
  "Bank, wallet and app connections": "ربط البنوك والمحافظ والتطبيقات",
  "API and AI agents (MCP)": "ربط برامجك ومساعدات الذكاء الاصطناعي (API وMCP)",
  "5 GB of receipts": "5 غيغابايت للإيصالات",
  "20 workspaces, 25 people each": "20 دفترًا، و25 شخصًا في كل دفتر",
  "5,000 AI credits a month": "5,000 وحدة للذكاء الاصطناعي كل شهر",
  "Everything in Pro": "كل ما في Pro",
  "50 GB of receipts": "50 غيغابايت للإيصالات",
  "Priority support": "نرد عليك قبل غيرك",
  // Notes FinanceOS writes on records it creates.
  Purchase: "ثمن الشراء",
  "Initial value": "القيمة عند الإضافة",
  Sold: "تم البيع",
  Disposed: "تم التخلص منه",
  "Currency changed": "تغيّرت العملة",
  // Forecast assumptions, returned by the finance engine.
  "Starts from the current balance of cash, bank and wallet accounts.": "نبدأ من المال الموجود الآن في البنك والمحافظ والنقود.",
  "Adds scheduled commitments, receivables and payables on their due dates.": "نحسب الدفعات الثابتة، وما لك عند الناس، وما عليك للناس، كلًّا في موعده.",
  "Subtracts your average day of unscheduled spending over the last 90 days.": "نطرح ما تصرفه عادةً كل يوم، حسب آخر 90 يومًا، دون الدفعات الثابتة.",
  "The shaded band is an 80% range for that unscheduled spending, not a guarantee.":
    "المساحة الملوّنة تبيّن كم قد يزيد الرقم أو ينقص بنسبة ثقة 80%. هذا توقّع وليس أمرًا مؤكدًا.",
};

export const serverCopy = (text: string, locale: Locale) => (locale === "ar-PS" ? (ARABIC[text] ?? text) : text);
