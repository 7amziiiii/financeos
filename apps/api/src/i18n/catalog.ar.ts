import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { catchError, map } from "rxjs";
import { DomainError } from "../common/errors.js";
import { localeFromCookieHeader } from "./locale.js";
import { providerMessageArabic } from "./provider-messages.ar.js";

// FinanceOS's own sentences in the connector, AI and storage catalogs. Only an exact
// built-in sentence in a display field is translated, so nothing a person typed changes.
const ARABIC: Record<string, string> = {
  "A sandbox bank and mobile-wallet feed with three months of realistic Dhaka household transactions. Every sync reveals a few newer days, so you can watch incremental sync, rules and duplicate detection at work.":
    "مثال جاهز لبنك ومحفظة إلكترونية، فيه معاملات غير حقيقية لبيت في دكا لثلاثة أشهر. في كل مرة تجلب البيانات تصل أيام جديدة، لترى كيف نضيف المعاملات ونطبّق القواعد ونكتشف المكرر.",
  "A Stripe-like sandbox for a business: gross revenue by customer and product, processing fees, refunds and weekly payouts, with signed webhooks you can fire yourself.":
    "مثال جاهز لعمل يستقبل المدفوعات مثل Stripe: الإيرادات من كل زبون ومنتج، والرسوم، والمبالغ التي أُعيدت، والتحويل الأسبوعي إلى البنك. يمكنك إرسال عمليات تجريبية بنفسك.",
  "Imports your Stripe balance activity: gross revenue by customer, Stripe fees as expenses, refunds, and payouts as transfers to your bank. Webhooks bring new charges in within seconds.":
    "يضيف عملياتك في Stripe: الإيرادات من كل زبون، ورسوم Stripe كمصروفات، والمبالغ التي أُعيدت، والتحويلات إلى بنكك. تصل العمليات الجديدة خلال ثوانٍ.",
  "Pull transactions, revenue, expenses, projects or invoices from your own app's JSON API. Map fields with dot paths; paging, auth and incremental sync included.":
    "يجلب المعاملات أو الإيرادات أو المصروفات أو المشاريع أو الفواتير من برنامجك الخاص (JSON API). تحتاج إلى مبرمج لتجهيزه.",
  "Let your own app push revenue, expenses and transactions the moment they happen: POST signed JSON events to a private URL. Duplicate deliveries are ignored.":
    "يرسل برنامجك الإيرادات والمصروفات والمعاملات إلى رابط خاص فور حدوثها (JSON بطلب POST). لا تُضاف العملية نفسها مرتين. تحتاج إلى مبرمج لتجهيزه.",
  "Import bank, card and bKash statements from CSV or Excel. Columns are detected for you and duplicates are flagged before anything is saved.":
    "ارفع كشف البنك أو البطاقة أو bKash من ملف CSV أو Excel. نتعرّف على الأعمدة وحدنا، ونبيّن لك المكرر قبل حفظ أي شيء.",
  "Sales, fees, refunds and withdrawals from your PayPal balance.": "المبيعات والرسوم والمبالغ التي أُعيدت وما تسحبه من رصيدك في PayPal.",
  "Multi-currency balances and transfers, with the rate Wise actually used.": "أرصدة وتحويلات بعملات متعددة، بسعر الصرف الذي استخدمته Wise فعليًا.",
  "Marketplace and client payments received in USD, EUR and GBP, and withdrawals to your local bank.":
    "المدفوعات التي تصلك من مواقع العمل والزبائن بالدولار واليورو والجنيه الإسترليني، وما تسحبه إلى بنكك.",
  "Orders, subscriptions, refunds and payouts from your merchant-of-record store.": "الطلبات والاشتراكات والمبالغ التي أُعيدت والتحويلات إلى بنكك من متجرك.",
  "Subscription revenue, taxes withheld, refunds and payouts.": "إيرادات الاشتراكات، والضرائب المخصومة، والمبالغ التي أُعيدت، والتحويلات إلى بنكك.",
  "Orders, refunds, payment fees and payouts from your Shopify store.": "الطلبات والمبالغ التي أُعيدت ورسوم الدفع والتحويلات إلى بنكك من متجرك على Shopify.",
  "Merchant collections and settlements from the bKash payment gateway.": "ما يدفعه لك الزبائن عبر bKash، وما يُحوَّل منه إلى حسابك.",
  "Direct feeds from banks that offer account APIs, starting with Bangladeshi banks' corporate APIs.":
    "ربط مباشر مع البنوك التي تسمح بذلك، والبداية مع حسابات الشركات في بنوك بنغلاديش.",
  "Keep invoices, bills and the chart of accounts in step with your accountant's books.": "تبقى فواتيرك وحساباتك مطابقة لما عند محاسبك.",
  "Two-way sync of invoices, bills and bank transactions with Xero.": "فواتيرك ومعاملات البنك هنا وفي Xero تبقى متطابقة: أي تغيير في أحدهما يصل إلى الآخر.",
  "Closed deals as expected revenue and customers as counterparties.": "البيع الذي اتفقت عليه يظهر كإيرادات متوقّعة، ويُضاف زبائنك إلى قائمة الأسماء.",
  "Projects and teams as FinanceOS projects, for cost tracking per project.": "تظهر المشاريع والفرق كمشاريع في FinanceOS لتعرف تكلفة كل مشروع.",
  "Bank feeds": "ربط البنوك",
  "Demo Bank & bKash": "بنك تجريبي وbKash",
  "Demo Payments": "مدفوعات تجريبية",
  "CSV & Excel statements": "كشوف CSV وExcel",
  "Custom API": "جلب من برنامجك (API)",
  "Custom webhook": "استقبال من برنامجك (Webhook)",
  "The currency the sandbox charges in.": "عملة المثال التجريبي.",
  "Payout account": "الحساب الذي تصل إليه التحويلات",
  "The bank account payouts land in. Without one, payouts are skipped (and listed in the sync log).":
    "حساب البنك الذي تصل إليه التحويلات. إذا لم تختره، لن نسجّل التحويلات وسنذكرها في سجل جلب البيانات.",
  "Restricted API key": "مفتاح Stripe للقراءة فقط (Restricted key)",
  "Create a restricted key in Stripe → Developers → API keys with read access to Balance, Balance transactions, Charges and Payouts.":
    "أنشئ مفتاحًا من نوع Restricted key من Stripe ← Developers ← API keys بصلاحية قراءة Balance وBalance transactions وCharges وPayouts.",
  "Webhook signing secret": "رمز الحماية من Stripe ‏(Signing secret)",
  "Optional. Add the webhook URL shown after connecting as an endpoint in Stripe (events: charge.succeeded, charge.refunded, payout.paid), then paste its signing secret here.":
    "يمكنك تركه فارغًا. بعد الربط سيظهر لك رابط استقبال، أضفه في Stripe كـ endpoint (الأحداث: charge.succeeded وcharge.refunded وpayout.paid)، ثم الصق رمز الحماية هنا.",
  "Payout bank account": "حساب البنك الذي تصل إليه التحويلات",
  "Payouts become transfers into this account. Without one, payouts are skipped.":
    "نسجّل ما يحوّله Stripe إلى بنكك في هذا الحساب. إذا لم تختره، لن نسجّل هذه التحويلات.",
  "Revenue category": "تصنيف الإيرادات",
  "Income category for charges (by name).": "اسم التصنيف لما يدفعه الزبائن.",
  "Fee category": "تصنيف الرسوم",
  "Expense category for Stripe fees (by name).": "اسم تصنيف المصروف لرسوم Stripe.",
  "History to import": "كم يومًا سابقًا نضيف؟",
  "Days of history the first sync reads (1–730).": "عدد الأيام السابقة التي نجلبها في أول مرة (من 1 إلى 730).",
  "Token / API key": "مفتاح الربط (Token / API key)",
  "Bearer token, the value of your API key header, or the basic-auth password.": "مفتاح Bearer، أو قيمة المفتاح المرسلة في Header، أو كلمة مرور Basic auth.",
  "Username (basic auth)": "اسم المستخدم (Basic auth)",
  "Base URL": "الرابط الأساسي",
  "Public https URL of your API.": "رابط برنامجك، ويبدأ بـ https.",
  'One of {"type":"none"}, {"type":"bearer"}, {"type":"header","name":"X-Api-Key"} or {"type":"basic"}. Secrets go in the credential fields.':
    'إحدى القيم {"type":"none"} أو {"type":"bearer"} أو {"type":"header","name":"X-Api-Key"} أو {"type":"basic"}. اكتب المفتاح أو كلمة المرور في بيانات الدخول، وليس هنا.',
  "Up to 10 endpoints. entity: transaction | revenue | expense | project | receivable. pagination: none | page (pageParam, sizeParam, pageSize, startPage) | cursor (cursorPath, cursorParam). mapping holds dot paths; amountUnit is major (12.50) or minor (1250).":
    "حتى 10 روابط (endpoints). entity: transaction | revenue | expense | project | receivable. pagination: none | page (pageParam, sizeParam, pageSize, startPage) | cursor (cursorPath, cursorParam). اكتب أماكن الحقول في mapping وبينها نقاط، وamountUnit إما major (12.50) أو minor (1250).",
  "Reads screenshots, receipts and PDFs. Requests use Anthropic's server-side model fallback.":
    "يقرأ لقطات الشاشة والإيصالات وملفات PDF. إذا تعطّل النموذج تختار Anthropic نموذجًا بديلًا تلقائيًا.",
  "V4.1 Flash reads screenshots and receipts. V4 Pro can't read images: pair it with an image model below.":
    "يقرأ V4.1 Flash لقطات الشاشة والإيصالات. أما V4 Pro فلا يقرأ الصور: أضف معه نموذج صور أدناه.",
  "A good, inexpensive image model to pair with DeepSeek.": "نموذج صور جيد وغير مكلف يُستخدم مع DeepSeek.",
  "One key for hundreds of models; use the provider/model ids OpenRouter lists.":
    "مفتاح واحد لمئات النماذج؛ استخدم معرّفات المزوّد/النموذج التي يعرضها OpenRouter.",
  "Runs on your own machine: free and private. Small models make more mistakes; every capture still waits for your review.":
    "يعمل على جهازك: مجاني وخاص. النماذج الصغيرة تخطئ أكثر، لكن لا شيء يُسجّل قبل مراجعتك.",
  "Use the model id LM Studio shows for the model you loaded.": "استخدم معرّف النموذج الذي يعرضه LM Studio للنموذج المحمّل.",
  "Any service with an OpenAI-style /chat/completions endpoint: vLLM, LiteLLM, Azure, a company gateway.":
    "أي خدمة لها نقطة /chat/completions بأسلوب OpenAI: مثل vLLM أو LiteLLM أو Azure أو بوابة الشركة.",
  "Ollama (local)": "Ollama (محلي)",
  "LM Studio (local)": "LM Studio (محلي)",
  "Other (OpenAI-compatible)": "أخرى (متوافقة مع OpenAI)",
  "This server's disk": "على هذا الخادم نفسه",
  "Bucket from the server's .env": "المستودع المحدد في ملف .env على الخادم",
  "S3-compatible bucket": "مستودع متوافق مع S3",
  "Removed Admin → Storage bucket": "مستودع أُزيل من الإدارة ← التخزين",
};

const DISPLAY_FIELDS = new Set(["name", "label", "description", "help", "note", "reason"]);
/** Fields that explain a problem or a test result: fixed sentences around a name, never someone's own words. */
const MESSAGE_FIELDS = new Set(["reason", "unavailableReason", "problem", "message", "error"]);

function localizeText(text: string, field: string): string {
  if (DISPLAY_FIELDS.has(field) && Object.hasOwn(ARABIC, text)) return ARABIC[text] as string;
  if (!MESSAGE_FIELDS.has(field)) return text;
  const whole = providerMessageArabic(text);
  if (whole !== text || field !== "error") return whole;
  // A failed file copy is "<file name>: <what went wrong>"; the name stays as it is.
  const at = text.indexOf(": ");
  return at === -1 ? text : text.slice(0, at + 2) + providerMessageArabic(text.slice(at + 2));
}

export function localizeCatalog(value: unknown, field = ""): unknown {
  if (typeof value === "string") return localizeText(value, field);
  if (Array.isArray(value)) return value.map((item) => localizeCatalog(item, field));
  // Dates and class instances serialise themselves; only plain objects are walked.
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, localizeCatalog(child, key)]));
}

@Injectable()
export class LocalizeCatalogInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const locale = localeFromCookieHeader(context.switchToHttp().getRequest().headers.cookie);
    if (locale !== "ar-PS") return next.handle();
    return next.handle().pipe(
      map((body) => localizeCatalog(body)),
      // A refused save carries the connection test's result in its details.
      catchError((error) => {
        throw error instanceof DomainError && error.details ? new DomainError(error.status, error.message, error.code, localizeCatalog(error.details)) : error;
      }),
    );
  }
}
