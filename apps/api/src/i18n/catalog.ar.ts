import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { map } from "rxjs";
import { localeFromCookieHeader } from "./locale.js";

// FinanceOS's own sentences in the connector, AI and storage catalogs. Only an exact
// built-in sentence in a display field is translated, so nothing a person typed changes.
const ARABIC: Record<string, string> = {
  "A sandbox bank and mobile-wallet feed with three months of realistic Dhaka household transactions. Every sync reveals a few newer days, so you can watch incremental sync, rules and duplicate detection at work.":
    "خلاصة تجريبية لبنك ومحفظة إلكترونية تضم معاملات منزلية واقعية من دكا لثلاثة أشهر. تكشف كل مزامنة بضعة أيام أحدث، لتشاهد المزامنة التدريجية والقواعد وكشف التكرار.",
  "A Stripe-like sandbox for a business: gross revenue by customer and product, processing fees, refunds and weekly payouts, with signed webhooks you can fire yourself.":
    "بيئة تجريبية لأعمال تشبه Stripe: إجمالي الإيرادات حسب العميل والمنتج، ورسوم المعالجة، والمبالغ المستردة، والتحويلات الأسبوعية، مع خطافات ويب موقعة يمكنك إطلاقها بنفسك.",
  "Imports your Stripe balance activity: gross revenue by customer, Stripe fees as expenses, refunds, and payouts as transfers to your bank. Webhooks bring new charges in within seconds.":
    "يستورد حركة رصيدك في Stripe: إجمالي الإيرادات حسب العميل، ورسوم Stripe كمصروفات، والمبالغ المستردة، والدفعات كتحويلات إلى بنكك. تجلب خطافات الويب العمليات الجديدة خلال ثوانٍ.",
  "Pull transactions, revenue, expenses, projects or invoices from your own app's JSON API. Map fields with dot paths; paging, auth and incremental sync included.":
    "اسحب المعاملات أو الإيرادات أو المصروفات أو المشاريع أو الفواتير من واجهة JSON في تطبيقك. اربط الحقول بمسارات منقطة، مع دعم الصفحات والمصادقة والمزامنة التدريجية.",
  "Let your own app push revenue, expenses and transactions the moment they happen: POST signed JSON events to a private URL. Duplicate deliveries are ignored.":
    "دع تطبيقك يرسل الإيرادات والمصروفات والمعاملات فور حدوثها: أرسل أحداث JSON موقعة بطلب POST إلى رابط خاص. يتم تجاهل الإرسالات المكررة.",
  "Import bank, card and bKash statements from CSV or Excel. Columns are detected for you and duplicates are flagged before anything is saved.":
    "استورد كشوف البنك والبطاقة وbKash من ملفات CSV أو Excel. تُكتشف الأعمدة تلقائيًا ويُشار إلى المكرر قبل حفظ أي شيء.",
  "Sales, fees, refunds and withdrawals from your PayPal balance.": "المبيعات والرسوم والمبالغ المستردة والسحوبات من رصيدك في PayPal.",
  "Multi-currency balances and transfers, with the rate Wise actually used.": "أرصدة وتحويلات بعملات متعددة، بسعر الصرف الذي استخدمته Wise فعليًا.",
  "Marketplace and client payments received in USD, EUR and GBP, and withdrawals to your local bank.":
    "مدفوعات الأسواق والعملاء المستلمة بعملات USD وEUR وGBP، والسحوبات إلى بنكك المحلي.",
  "Orders, subscriptions, refunds and payouts from your merchant-of-record store.":
    "الطلبات والاشتراكات والمبالغ المستردة والدفعات من متجرك لدى التاجر المسجّل.",
  "Subscription revenue, taxes withheld, refunds and payouts.": "إيرادات الاشتراكات والضرائب المقتطعة والمبالغ المستردة والدفعات.",
  "Orders, refunds, payment fees and payouts from your Shopify store.": "الطلبات والمبالغ المستردة ورسوم الدفع والدفعات من متجرك على Shopify.",
  "Merchant collections and settlements from the bKash payment gateway.": "تحصيلات التاجر والتسويات من بوابة دفع bKash.",
  "Direct feeds from banks that offer account APIs, starting with Bangladeshi banks' corporate APIs.":
    "خلاصات مباشرة من البنوك التي توفر واجهات حسابات، بدءًا بواجهات الشركات في بنوك بنغلاديش.",
  "Keep invoices, bills and the chart of accounts in step with your accountant's books.": "أبقِ الفواتير ودليل الحسابات متوافقة مع دفاتر محاسبك.",
  "Two-way sync of invoices, bills and bank transactions with Xero.": "مزامنة ثنائية الاتجاه للفواتير والمعاملات البنكية مع Xero.",
  "Closed deals as expected revenue and customers as counterparties.": "الصفقات المغلقة كإيرادات متوقعة، والعملاء كأطراف مقابلة.",
  "Projects and teams as FinanceOS projects, for cost tracking per project.": "المشاريع والفرق كمشاريع في FinanceOS لتتبّع تكلفة كل مشروع.",
  "Bank feeds": "خلاصات البنوك",
  "Demo Bank & bKash": "بنك تجريبي وbKash",
  "Demo Payments": "مدفوعات تجريبية",
  "CSV & Excel statements": "كشوف CSV وExcel",
  "Custom API": "واجهة API مخصصة",
  "Custom webhook": "خطاف ويب مخصص",
  "The currency the sandbox charges in.": "العملة التي تحصّل بها البيئة التجريبية.",
  "Payout account": "حساب استلام الدفعات",
  "The bank account payouts land in. Without one, payouts are skipped (and listed in the sync log).":
    "الحساب البنكي الذي تصل إليه الدفعات. بدونه تُتخطى الدفعات وتُذكر في سجل المزامنة.",
  "Restricted API key": "مفتاح API مقيّد",
  "Create a restricted key in Stripe → Developers → API keys with read access to Balance, Balance transactions, Charges and Payouts.":
    "أنشئ مفتاحًا مقيّدًا من Stripe ← Developers ← API keys بصلاحية قراءة Balance وBalance transactions وCharges وPayouts.",
  "Webhook signing secret": "مفتاح توقيع خطاف الويب",
  "Optional. Add the webhook URL shown after connecting as an endpoint in Stripe (events: charge.succeeded, charge.refunded, payout.paid), then paste its signing secret here.":
    "اختياري. أضف رابط خطاف الويب الظاهر بعد الربط كنقطة نهاية في Stripe (الأحداث: charge.succeeded وcharge.refunded وpayout.paid)، ثم الصق مفتاح التوقيع هنا.",
  "Payout bank account": "الحساب البنكي للدفعات",
  "Payouts become transfers into this account. Without one, payouts are skipped.": "تصبح الدفعات تحويلات إلى هذا الحساب. بدونه تُتخطى الدفعات.",
  "Revenue category": "فئة الإيرادات",
  "Income category for charges (by name).": "فئة الدخل للعمليات المحصّلة (بالاسم).",
  "Fee category": "فئة الرسوم",
  "Expense category for Stripe fees (by name).": "فئة المصروف لرسوم Stripe (بالاسم).",
  "History to import": "السجل المراد استيراده",
  "Days of history the first sync reads (1–730).": "عدد أيام السجل التي تقرؤها المزامنة الأولى (1–730).",
  "Token / API key": "الرمز / مفتاح API",
  "Bearer token, the value of your API key header, or the basic-auth password.": "رمز Bearer، أو قيمة ترويسة مفتاح API، أو كلمة مرور المصادقة الأساسية.",
  "Username (basic auth)": "اسم المستخدم (المصادقة الأساسية)",
  "Base URL": "الرابط الأساسي",
  "Public https URL of your API.": "رابط https العام لواجهتك البرمجية.",
  'One of {"type":"none"}, {"type":"bearer"}, {"type":"header","name":"X-Api-Key"} or {"type":"basic"}. Secrets go in the credential fields.':
    'إحدى القيم {"type":"none"} أو {"type":"bearer"} أو {"type":"header","name":"X-Api-Key"} أو {"type":"basic"}. تُكتب الأسرار في حقول بيانات الاعتماد.',
  "Up to 10 endpoints. entity: transaction | revenue | expense | project | receivable. pagination: none | page (pageParam, sizeParam, pageSize, startPage) | cursor (cursorPath, cursorParam). mapping holds dot paths; amountUnit is major (12.50) or minor (1250).":
    "حتى 10 نقاط نهاية. entity: transaction | revenue | expense | project | receivable. pagination: none | page (pageParam, sizeParam, pageSize, startPage) | cursor (cursorPath, cursorParam). يحوي mapping مسارات منقطة، وamountUnit إما major (12.50) أو minor (1250).",
  "Reads screenshots, receipts and PDFs. Requests use Anthropic's server-side model fallback.":
    "يقرأ لقطات الشاشة والإيصالات وملفات PDF. تستخدم الطلبات البديل التلقائي للنموذج من خادم Anthropic.",
  "V4.1 Flash reads screenshots and receipts. V4 Pro can't read images: pair it with an image model below.":
    "يقرأ V4.1 Flash لقطات الشاشة والإيصالات. أما V4 Pro فلا يقرأ الصور: أضف معه نموذج صور أدناه.",
  "A good, inexpensive image model to pair with DeepSeek.": "نموذج صور جيد وغير مكلف يُستخدم مع DeepSeek.",
  "One key for hundreds of models; use the provider/model ids OpenRouter lists.":
    "مفتاح واحد لمئات النماذج؛ استخدم معرّفات المزوّد/النموذج التي يعرضها OpenRouter.",
  "Runs on your own machine: free and private. Small models make more mistakes; every capture still waits for your review.":
    "يعمل على جهازك: مجاني وخاص. النماذج الصغيرة تخطئ أكثر، وتبقى كل عملية التقاط بانتظار مراجعتك.",
  "Use the model id LM Studio shows for the model you loaded.": "استخدم معرّف النموذج الذي يعرضه LM Studio للنموذج المحمّل.",
  "Any service with an OpenAI-style /chat/completions endpoint: vLLM, LiteLLM, Azure, a company gateway.":
    "أي خدمة لها نقطة /chat/completions بأسلوب OpenAI: مثل vLLM أو LiteLLM أو Azure أو بوابة الشركة.",
  "Ollama (local)": "Ollama (محلي)",
  "LM Studio (local)": "LM Studio (محلي)",
  "Other (OpenAI-compatible)": "أخرى (متوافقة مع OpenAI)",
  "AI is turned off on this server (AI_PROVIDER=none)": "الذكاء الاصطناعي متوقف على هذا الخادم (AI_PROVIDER=none)",
  "This server's disk": "قرص هذا الخادم",
  "Bucket from the server's .env": "المستودع المحدد في ملف .env على الخادم",
  "S3-compatible bucket": "مستودع متوافق مع S3",
  "Removed Admin → Storage bucket": "مستودع أُزيل من الإدارة ← التخزين",
};

const DISPLAY_FIELDS = new Set(["name", "label", "description", "help", "note", "reason"]);

export function localizeCatalog(value: unknown, field = ""): unknown {
  if (typeof value === "string") return DISPLAY_FIELDS.has(field) ? (ARABIC[value] ?? value) : value;
  if (Array.isArray(value)) return value.map((item) => localizeCatalog(item, field));
  // Dates and class instances serialise themselves; only plain objects are walked.
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, localizeCatalog(child, key)]));
}

@Injectable()
export class LocalizeCatalogInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const locale = localeFromCookieHeader(context.switchToHttp().getRequest().headers.cookie);
    return next.handle().pipe(map((body) => (locale === "ar-PS" ? localizeCatalog(body) : body)));
  }
}
