import type { Locale } from "./i18n";

// Built-in English sentences from @financeos/core. For plan text: An admin can rewrite it, so only
// an exact built-in sentence is translated; anything else shows as they wrote it.
const ARABIC: Record<string, string> = {
  "Your own money, tracked properly.": "تتبّع أموالك الخاصة كما ينبغي.",
  "For freelancers and busy households.": "للمستقلين والأسر كثيرة المشاغل.",
  "For small companies and their accountants.": "للشركات الصغيرة ومحاسبيها.",
  "Personal and business workspace": "مساحة عمل شخصية وأخرى للأعمال",
  "Unlimited transactions": "معاملات بلا حدود",
  "Receipts and invoices (250 MB)": "الإيصالات والفواتير (250 ميغابايت)",
  "50 AI credits a month": "50 وحدة ذكاء اصطناعي شهريًا",
  "5 workspaces, 5 people each": "5 مساحات عمل، و5 أشخاص في كل منها",
  "1,000 AI credits a month": "1,000 وحدة ذكاء اصطناعي شهريًا",
  "Bank, wallet and app connections": "ربط البنوك والمحافظ والتطبيقات",
  "API and AI agents (MCP)": "واجهة API ووكلاء الذكاء الاصطناعي (MCP)",
  "5 GB of receipts": "5 غيغابايت للإيصالات",
  "20 workspaces, 25 people each": "20 مساحة عمل، و25 شخصًا في كل منها",
  "5,000 AI credits a month": "5,000 وحدة ذكاء اصطناعي شهريًا",
  "Everything in Pro": "كل ما في Pro",
  "50 GB of receipts": "50 غيغابايت للإيصالات",
  "Priority support": "دعم ذو أولوية",
  // Notes FinanceOS writes on records it creates.
  Purchase: "الشراء",
  "Initial value": "القيمة الأولية",
  Sold: "تم البيع",
  Disposed: "تم التخلص منه",
  "Currency changed": "تغيّرت العملة",
  // Forecast assumptions, returned by the finance engine.
  "Starts from the current balance of cash, bank and wallet accounts.": "يبدأ من الرصيد الحالي لحسابات النقد والبنوك والمحافظ.",
  "Adds scheduled commitments, receivables and payables on their due dates.": "يضيف الالتزامات المجدولة والمستحقات لك وعليك في تواريخ استحقاقها.",
  "Subtracts your average day of unscheduled spending over the last 90 days.": "يطرح متوسط إنفاقك اليومي غير المجدول خلال آخر 90 يومًا.",
  "The shaded band is an 80% range for that unscheduled spending, not a guarantee.": "النطاق المظلّل هو مدى بنسبة 80% لذلك الإنفاق غير المجدول، وليس ضمانًا.",
};

export const serverCopy = (text: string, locale: Locale) => (locale === "ar-PS" ? (ARABIC[text] ?? text) : text);
