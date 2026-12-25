/**
 * Arabic for what FinanceOS says about the AI service and the file storage it talks to: why they are
 * unavailable, and what each connection test found. Text from the provider itself (in brackets, quotes
 * or after a colon) is kept as it is, and anything that is not one of these sentences passes through.
 */
const EXACT: Readonly<Record<string, string>> = {
  // AI service
  "AI is starting": "الذكاء الاصطناعي يبدأ العمل الآن",
  "AI is not configured": "الذكاء الاصطناعي غير جاهز بعد",
  "AI is turned off on this server (AI_PROVIDER=none)": "الذكاء الاصطناعي متوقف على هذا الخادم (AI_PROVIDER=none)",
  "This AI configuration can't be used": "لا يمكن استخدام إعدادات الذكاء الاصطناعي هذه",
  "The image model is missing its key or endpoint": "ينقص نموذج الصور المفتاح أو الرابط",
  "Nothing to test: no model is set up": "لا يوجد ما نجرّبه. اختر نموذجًا أولًا",
  "The AI provider is rate limiting requests": "وصلت طلبات كثيرة إلى خدمة الذكاء الاصطناعي. حاول بعد قليل",
  "The AI provider did not answer in time": "تأخر جواب الذكاء الاصطناعي. حاول مرة أخرى",
  "Could not reach the AI provider": "لم نستطع الاتصال بخدمة الذكاء الاصطناعي",
  "The AI provider rejected the API key": "مفتاح خدمة الذكاء الاصطناعي غير صحيح",
  "The AI provider is overloaded": "خدمة الذكاء الاصطناعي مشغولة الآن. حاول بعد قليل",
  "The AI provider failed": "حدث خطأ في خدمة الذكاء الاصطناعي",
  "The model declined to process this request": "رفض الذكاء الاصطناعي هذا الطلب",
  "The model declined to continue": "توقف الذكاء الاصطناعي ولم يكمل",
  "The model's answer was cut off before it finished": "انقطع الجواب قبل أن يكتمل. حاول مرة أخرى",
  "The model's answer did not match the expected format": "لم نفهم جواب الذكاء الاصطناعي. حاول مرة أخرى",
  // AI connection test
  "Valid JSON, no transaction found": "وصل الجواب بشكل صحيح، لكن لم يجد معاملة",
  "The model answered without calling the tool": "أجاب النموذج دون أن يستخدم الأداة",
  "Called the tool and answered": "استخدم الأداة وأجاب",
  "Accepted an image": "استطاع قراءة صورة",
  "The test failed": "لم تنجح التجربة",
  // File storage and its test
  "Saved a small test file": "حفظنا ملفًا صغيرًا للتجربة",
  "Read it back unchanged": "فتحنا الملف وكان كما حفظناه",
  "Deleted it again": "حذفنا ملف التجربة",
  "The file read back differs from the one saved": "الملف الذي فتحناه يختلف عن الملف الذي حفظناه",
  "Storage works: files can be saved, opened and deleted": "مكان حفظ الملفات يعمل: يمكن حفظ الملفات وفتحها وحذفها",
  "The saved settings can't be used": "لا يمكن استخدام الإعدادات المحفوظة",
  "The saved secret access key can't be decrypted (was ENCRYPTION_KEY changed?). Paste it again and save.":
    "لم نستطع قراءة المفتاح السري المحفوظ (هل تغيّر ENCRYPTION_KEY؟). الصقه مرة أخرى واحفظ.",
  "The access key ID isn't recognised. Copy it again from the API token page.": "رقم المفتاح (Access key ID) غير معروف. انسخه مرة أخرى من صفحة API token.",
  "The secret access key doesn't belong to this access key ID.": "المفتاح السري لا يخص رقم المفتاح (Access key ID) هذا.",
  "The storage service rejected the credentials.": "لم تقبل خدمة حفظ الملفات بيانات الدخول.",
  "The file isn't in the bucket any more.": "الملف لم يعد موجودًا في مكان التخزين.",
  "The file isn't on this server's disk any more.": "الملف لم يعد موجودًا على هذا الخادم.",
};

const PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  // AI service
  [
    /^The saved (.+) key can't be decrypted \(was ENCRYPTION_KEY changed\?\)\. Save the key again in Admin → AI\.$/,
    "لم نستطع قراءة مفتاح $1 المحفوظ (هل تغيّر ENCRYPTION_KEY؟). احفظ المفتاح مرة أخرى من الإدارة ← الذكاء الاصطناعي.",
  ],
  [/^Choose a model for (.+)\.$/, "اختر نموذجًا لخدمة $1."],
  [/^(.+) needs an endpoint URL\.$/, "أدخل رابط خدمة $1."],
  [
    /^No API key for (.+)\. Add it in Admin → AI or set (\S+) on the server\.$/,
    "لا يوجد مفتاح لخدمة $1. أضفه من الإدارة ← الذكاء الاصطناعي، أو ضعه في $2 على الخادم.",
  ],
  [/^No API key for (.+)\. Add it in Admin → AI\.$/, "لا يوجد مفتاح لخدمة $1. أضفه من الإدارة ← الذكاء الاصطناعي."],
  [/^Could not reach the AI provider at (\S+)$/, "لم نستطع الاتصال بخدمة الذكاء الاصطناعي على $1"],
  [/^The AI provider rejected the API key \((.+)\)$/s, "مفتاح خدمة الذكاء الاصطناعي غير صحيح ($1)"],
  [/^The AI provider account has no credit left \((.+)\)$/s, "انتهى الرصيد في حساب خدمة الذكاء الاصطناعي ($1)"],
  [/^The AI provider failed \((.+)\)$/s, "حدث خطأ في خدمة الذكاء الاصطناعي ($1)"],
  [/^The AI provider doesn't know this model or endpoint \((.+)\)$/s, "خدمة الذكاء الاصطناعي لا تعرف هذا النموذج أو الرابط ($1)"],
  [/^The AI provider rejected the request: (.+)$/s, "رفضت خدمة الذكاء الاصطناعي الطلب: $1"],
  [/^(\S+) can't read images$/, "النموذج $1 لا يقرأ الصور"],
  [/^(\S+) can't read PDFs$/, "النموذج $1 لا يقرأ ملفات PDF"],
  [/^(\S+) can't use tools$/, "النموذج $1 لا يستخدم الأدوات"],
  // AI connection test
  [/^Answered: “(.*)”$/s, "الجواب: «$1»"],
  [/^Read (\S+) (\S*) at (.+)$/, "قرأ المبلغ $1 $2 من $3"],
  [/^(.+ · \S+) works$/, "$1 يعمل"],
  // File storage
  [
    /^There's no bucket called "(.+)" in this Cloudflare account\. Check the name, or create it first\.$/,
    'لا يوجد مستودع باسم "$1" في حساب Cloudflare هذا. تأكد من الاسم، أو أنشئه أولًا.',
  ],
  [/^There's no bucket called "(.+)"\. Check the name, or create it first\.$/, 'لا يوجد مستودع باسم "$1". تأكد من الاسم، أو أنشئه أولًا.'],
  [
    /^The token isn't allowed to use "(.+)"\. In Cloudflare → R2 → Manage API tokens, give it Object Read & Write on this bucket\.$/,
    'المفتاح لا يسمح باستخدام "$1". افتح Cloudflare ← R2 ← Manage API tokens، وأعطه Object Read & Write على هذا المستودع.',
  ],
  [
    /^The key isn't allowed to use "(.+)"\. It needs s3:PutObject, s3:GetObject and s3:DeleteObject on the bucket\.$/,
    'المفتاح لا يسمح باستخدام "$1". يحتاج إلى s3:PutObject وs3:GetObject وs3:DeleteObject على المستودع.',
  ],
  [/^Can't find (.+)\. Check the account ID\.$/, "لم نجد $1. تأكد من رقم الحساب (Account ID)."],
  [/^Can't find (.+)\. Check the endpoint URL\.$/, "لم نجد $1. تأكد من الرابط."],
  [/^Nothing is answering at (.+)\.$/, "لا يوجد رد من $1."],
  [/^(.+) didn't answer within (\d+) seconds\.$/, "لم يرد $1 في الوقت المحدد (بالثواني: $2)."],
];

export function providerMessageArabic(text: string): string {
  if (Object.hasOwn(EXACT, text)) return EXACT[text] as string;
  for (const [pattern, replacement] of PATTERNS) if (pattern.test(text)) return text.replace(pattern, replacement);
  return text;
}
