import { DEFAULT_LOCALE, type Locale } from "./locale.js";
import { providerMessageArabic } from "./provider-messages.ar.js";

/**
 * Arabic (ar-PS) for the error messages the API sends to the web app.
 *
 * The English messages stay the source of truth: they are what the code throws
 * and what tests and logs read. This table only changes what a person sees when
 * their locale is Arabic. Unknown messages pass through unchanged.
 *
 * Exact messages come first; patterns cover the interpolated ones, where `$1`,
 * `$2` … are the captured values (names, amounts, dates).
 */
export const ERROR_MESSAGES_AR: Readonly<Record<string, string>> = {
  // Generic and auth
  "You do not have permission to do that": "لا يمكنك القيام بذلك. اطلب من صاحب الدفتر أو المدير",
  "Sign in to continue": "سجّل الدخول للمتابعة",
  "Too many requests, try again shortly": "طلبات كثيرة جداً، حاول مرة أخرى بعد قليل",
  "Something went wrong. It has been logged.": "حدث خطأ ووصلنا بلاغ به. حاول مرة أخرى.",
  "A record with these details already exists": "هذه البيانات مسجّلة من قبل",
  "A referenced record does not exist or is still in use": "لم تكتمل العملية: يوجد شيء مرتبط بها غير موجود أو ما زال مستخدماً",
  "The change would break a ledger rule": "لا يمكن حفظ هذا التغيير لأنه يجعل الأرصدة غير صحيحة",
  "Invalid identifier or value": "توجد قيمة غير صحيحة",
  "Invalid request": "البيانات المرسلة غير صحيحة",
  "Invalid input": "ما أدخلته غير صحيح",
  Required: "مطلوب",
  "Invalid webhook signature": "رمز التحقق غير صحيح",
  "Invalid cron secret": "رمز المهمة التلقائية غير صحيح",
  "This API key is invalid, revoked or expired": "مفتاح الربط خاطئ أو ملغى أو انتهت مدته",
  "Missing API key. Send it as Authorization: Bearer ew_live_…": "مفتاح الربط غير موجود. أرسله هكذا Authorization: Bearer ew_live_…",
  "This account is suspended": "هذا الحساب موقوف",
  "The copilot is for signed-in people": "سجّل الدخول لاستخدام المساعد",
  "Only a signed-in person can do this": "سجّل الدخول أولاً للقيام بذلك",
  "Platform administrators only": "لمديري المنصة فقط",
  "You are not a member of that workspace": "لست عضواً في هذا الدفتر",

  "This request did not come from the app. Reload the page and try again.": "لم يصل الطلب من التطبيق نفسه. أعد فتح الصفحة وحاول مرة أخرى.",
  "Type the email address of your account exactly to confirm": "اكتب البريد الإلكتروني لحسابك كما هو للتأكيد",
  "Delete your own account from Settings → Data & account": "احذف حسابك من الإعدادات ← البيانات والحساب",
  "Unknown timezone": "لا نعرف هذا التوقيت. اختر مدينة من القائمة",
  "Currency must be a three-letter ISO code": "اكتب رمز العملة من 3 أحرف، مثل ILS",
  "Expected income needs an income category": "اختر تصنيف دخل للمال الذي تنتظر استلامه",
  "That is an income category; choose an expense category": "هذا تصنيف دخل، اختر تصنيف مصروف",
  "Admins can change members and viewers, and only to member or viewer": "المدير يمكنه فقط أن يجعل العضو مشاهداً أو المشاهد عضواً",
  "You can't change this person's role": "لا يمكنك تغيير نوع عضوية هذا الشخص",
  "You can't leave your only workspace. Create another one first.": "هذا دفترك الوحيد ولا يمكنك الخروج منه. أنشئ دفترًا آخر أولًا.",
  "Admins can invite members and viewers. Only the owner can add admins.": "المدير يدعو الأعضاء والمشاهدين. صاحب الدفتر وحده يضيف المديرين.",
  "You can't invite people with that role": "لا يمكنك دعوة أشخاص بهذا النوع من العضوية",
  "This connection has no webhook secret; rotate the webhook to create one": "لا يوجد رمز حماية لهذا الربط. اضغط «تغيير الرابط ورمز الحماية».",
  "Webhook runs are retried by the sender; sync the integration instead": "المصدر هو الذي يعيد إرسال هذه البيانات. اضغط «جلب البيانات الآن».",
  "This import is already running": "هذا الملف يُضاف الآن",
  "Attach a file in the `file` field": "أرفق ملفًا",
  "Attach the statement in the `file` field": "أرفق كشف الحساب",
  "Attach a screenshot, photo or PDF in the `file` field": "أرفق صورة أو ملف PDF",
  "This file is in the bucket named in the server's .env (S3_BUCKET), which is no longer set":
    "هذا الملف محفوظ في مكان تخزين محدد في إعدادات الخادم (S3_BUCKET) ولم يعد موجودًا",
  "This file is in the bucket that was set up in Admin → Storage, which has since been removed. Save those settings again to open it":
    "هذا الملف محفوظ في مكان تخزين تم حذفه من الإدارة ← التخزين. احفظ إعداداته من جديد لتفتحه",

  // Workspaces, roles and teams
  "Viewers can't make changes": "أنت مشاهد فقط، ولا يمكنك تغيير شيء",
  "Viewers can look but not change anything": "المشاهد يرى فقط ولا يغيّر شيئاً",
  "Only the owner can transfer ownership": "صاحب الدفتر وحده يمكنه نقله إلى شخص آخر",
  "Only the owner can delete this workspace": "صاحب الدفتر وحده يمكنه حذفه",
  "You can't change your own role": "لا يمكنك تغيير نوع عضويتك بنفسك",
  "The owner's role can't be changed. The owner can transfer ownership instead.": "لا يمكن تغيير عضوية صاحب الدفتر، لكن يمكنه نقل الدفتر إلى شخص آخر.",
  "The owner can't be removed from their workspace": "لا يمكن إزالة صاحب الدفتر من دفتره",
  "Admins can remove members and viewers only": "يمكن للمديرين إزالة الأعضاء والمشاهدين فقط",
  "Transfer ownership to someone else before you leave this workspace": "انقل الدفتر إلى شخص آخر قبل أن تغادره",
  "To remove yourself, leave the workspace instead": "إذا أردت الخروج، فاستخدم «مغادرة الدفتر»",
  "Verify your email address first, then open the invitation link again.": "أكّد بريدك الإلكتروني أولاً، ثم افتح رابط الدعوة مرة أخرى.",
  "This invitation has already been used. Ask for a new one if you still need access.":
    "استُخدمت هذه الدعوة من قبل. اطلب دعوة جديدة إذا كنت ما زلت تريد الانضمام.",
  "This invitation has expired. Ask the person who invited you to send a new one.": "انتهت مدة هذه الدعوة. اطلب من الشخص الذي دعاك إرسال دعوة جديدة.",
  "This invitation was withdrawn. Ask for a new one if you still need access.": "أُلغيت هذه الدعوة. اطلب دعوة جديدة إذا كنت ما زلت تريد الانضمام.",
  "This invitation changed meanwhile. Reload and try again.": "تغيّرت هذه الدعوة قبل قليل. أعد فتح الصفحة وحاول مرة أخرى.",
  "This person's role changed meanwhile. Reload and try again.": "تغيّر نوع عضوية هذا الشخص قبل قليل. أعد فتح الصفحة وحاول مرة أخرى.",
  "Ownership changed meanwhile. Reload and try again.": "انتقل الدفتر إلى شخص آخر قبل قليل. أعد فتح الصفحة وحاول مرة أخرى.",
  "You already own this workspace": "أنت صاحب هذا الدفتر",
  "The main currency can't change once transactions are recorded, because totals would add different currencies together":
    "لا يمكن تغيير العملة الأساسية بعد تسجيل معاملات، لأن المجاميع ستجمع عملات مختلفة معاً.",
  "Their earlier salaries have no currency of their own, so the currency can't change": "بعض رواتبه القديمة لا تذكر عملتها، لذلك لا يمكن تغيير العملة.",
  "Your role in this workspace changed meanwhile. Reload and try again.": "تغيّر نوع عضويتك في هذا الدفتر قبل قليل. أعد فتح الصفحة وحاول مرة أخرى.",
  "This person is no longer in the workspace. Reload and try again.": "هذا الشخص لم يعد في الدفتر. أعد فتح الصفحة وحاول مرة أخرى.",
  "You can't open this workspace any more, so nothing was changed. Reload the page.": "لم يعد بإمكانك فتح هذا الدفتر، ولم يتغيّر فيه شيء. أعد فتح الصفحة.",
  "You are the only administrator of this service. Make someone else an administrator before you delete your account.":
    "أنت المدير الوحيد للتطبيق. اجعل شخصاً آخر مديراً أولاً، ثم احذف حسابك.",
  "You opened someone else's account to look at it. You can't change anything in it.": "فتحت حساب شخص آخر لتراه فقط. لا يمكنك تغيير شيء فيه.",
  "You own workspaces other people still use. Transfer their ownership or delete them before deleting your account.":
    "لديك دفاتر يستخدمها آخرون. انقلها إلى شخص آخر أو احذفها قبل حذف حسابك.",
  "This person owns workspaces other people still use. Those need a new owner (or to be deleted) first.":
    "لدى هذا الشخص دفاتر يستخدمها آخرون. يجب نقلها إلى شخص آخر أو حذفها أولاً.",
  "You can't delete your only workspace. Create another one first, or delete your account instead.":
    "لا يمكنك حذف دفترك الوحيد. أنشئ دفتراً آخر أولاً، أو احذف حسابك.",
  "Type the workspace name exactly as shown to confirm": "للتأكيد، اكتب اسم الدفتر كما يظهر تماماً",
  "Projects exist only in business workspaces.": "المشاريع موجودة في دفتر العمل فقط.",
  "Project budgets belong to business workspaces": "ميزانيات المشاريع موجودة في دفتر العمل فقط",
  "This is available in business workspaces": "هذا متاح في دفتر العمل فقط",

  // Connections and imports
  "Reconnect this integration first": "أعد ربط هذا التطبيق أولاً",
  "Reconnect this integration before syncing it": "أعد ربط هذا التطبيق قبل جلب البيانات منه",
  "Account not found in this workspace": "هذا الحساب غير موجود في هذا الدفتر",
  "This is not a CSV or .xlsx file": "ارفع ملفاً من نوع CSV أو Excel ‏(.xlsx)",
  "Old .xls workbooks are not supported. Save the file as .xlsx or CSV and upload it again.":
    "ملفات .xls القديمة غير مدعومة. احفظ الملف بصيغة .xlsx أو CSV وارفعه مرة أخرى.",
  "PDF statements are extracted by AI capture. Upload the PDF there, or export CSV/Excel from your bank.":
    "ارفع ملف PDF من صفحة «إضافة سريعة»، أو نزّل الكشف من بنكك بصيغة CSV أو Excel.",
  "This Excel file could not be read. Save it again as .xlsx (or export CSV) and retry.":
    "لم نستطع قراءة ملف Excel هذا. احفظه من جديد بصيغة .xlsx أو CSV وارفعه مرة أخرى.",
  "The workbook has no sheets": "ملف Excel فارغ",
  "No rows found under the header row": "لا توجد معاملات تحت عناوين الأعمدة",
  "Could not find a header row. The first row should name the columns (Date, Description, Amount…).":
    "لم نجد عناوين الأعمدة. يجب أن يكون في السطر الأول أسماء الأعمدة (التاريخ، الوصف، المبلغ…).",
  "Choose the account and map the columns first": "اختر الحساب وحدد الأعمدة أولاً",
  "Every file is already there": "كل الملفات موجودة بالفعل",
  "Paste the secret access key": "الصق المفتاح السري للوصول",
  "Paste the whole secret access key": "الصق المفتاح السري للوصول كاملاً",
  "Paste the whole access key ID": "الصق معرّف مفتاح الوصول كاملاً",

  // Money and ledger
  "A voided transaction cannot be edited": "لا يمكن تعديل معاملة ملغاة",
  "That transaction was voided": "تم إلغاء هذه المعاملة",
  "That transaction is already voided": "هذه المعاملة ملغاة بالفعل",
  "The purchase transaction was voided": "تم إلغاء معاملة الشراء",
  "A manual payment with this reference is already recorded": "سُجّلت دفعة بهذا الرقم من قبل",
  "The end date is before the start date": "تاريخ الانتهاء قبل تاريخ البداية",
  "A valuation cannot be dated in the future": "لا يمكن أن يكون تاريخ القيمة في المستقبل",
  "The due date is before the issue date": "موعد الدفع قبل تاريخ البداية",
  "The next renewal date must come after the purchase": "يجب أن يكون التجديد القادم بعد تاريخ الشراء",
  "The next due date is after the end date": "موعد الدفع القادم بعد تاريخ الانتهاء",
  "This schedule has no more due dates. Change its end date to resume it.": "انتهت مواعيد هذه الدفعة. غيّر تاريخ الانتهاء لتستمر.",
  "This item does not name two transactions": "لم نجد المعاملتين لنقارن بينهما",
  "Money lent is a loan receivable, not an invoice": "المال الذي أقرضته يُسجَّل كقرض وليس كفاتورة",
  "Give the name, amount and next date to track this": "أدخل الاسم والمبلغ والموعد القادم",
  "Enter what it sold for": "أدخل سعر البيع",
  "Enter the purchase price to record the payment": "أدخل سعر الشراء لتسجيل الدفعة",
  "Deductions cannot be more than gross pay": "لا يمكن أن تكون الخصومات أكبر من الراتب",
  "Choose two different accounts": "اختر حسابين مختلفين",
  "Choose the account this was paid from": "اختر الحساب الذي دُفع منه هذا المبلغ",
  "Choose the account this money moved through": "اختر الحساب الذي خرج منه المبلغ أو دخل إليه",
  "Budgets track spending: choose an expense category": "الميزانية للمصروفات فقط. اختر تصنيف مصروفات",
  "A transfer needs the account the money went to": "اختر الحساب الذي وصل إليه التحويل",
  "A transaction can have at most 10 attachments": "يمكن أن يكون للمعاملة 10 مرفقات كحد أقصى",
  "A sale cannot be dated in the future": "لا يمكن أن يكون تاريخ البيع في المستقبل",
  "A receivable's category must be an income category": "اختر تصنيف دخل للدين الذي لك",
  "A liability's category must be an expense category": "اختر تصنيف مصروفات للدين الذي عليك",
  "A custom report needs a start and an end date": "اختر تاريخ البداية وتاريخ النهاية للتقرير",
  "A rate needs two different currencies": "اختر عملتين مختلفتين لسعر الصرف",
  "There are no proceeds to record": "أدخل ثمن البيع لتسجيله في الحساب",
  "A category cannot be its own parent": "لا يمكن وضع التصنيف داخل نفسه",
  "Posted captures cannot be discarded": "لا يمكن تجاهل هذه الإضافة لأن معاملاتها سُجّلت",
  "This duplicate is already settled": "اخترت من قبل أي المعاملتين تبقى",
  "One of these two transactions is already deleted, so there is nothing left to choose": "إحدى المعاملتين محذوفة من قبل، فلم يبقَ ما تختاره",
  "The transaction you want to keep was already deleted, so the other one was not touched": "المعاملة التي تريد إبقاءها محذوفة من قبل، لذلك لم نحذف الأخرى",
  "You already track this payment": "أضفت هذه الدفعة من قبل، وهي ما زالت موجودة",
  "This suggestion is already settled. Reopen it to track it.": "انتهيت من هذا الاقتراح من قبل. أعده إلى القائمة أولاً لتضيفه.",
  "This capture is still being read": "ما زلنا نقرأ ما أضفته. انتظر قليلاً",
  "This goal is archived": "هذا الهدف مخفي",
  "The currency of an account with transactions cannot change": "لا يمكن تغيير عملة حساب فيه معاملات",
  "The currency of an asset with transactions cannot change": "لا يمكن تغيير عملة شيء تملكه بعد تسجيل معاملات له",
  "The currency of an investment with transactions cannot change": "لا يمكن تغيير عملة استثمار له معاملات",
  "The currency of a receivable with payments cannot change": "لا يمكن تغيير عملة دين سُجّلت له دفعات",
  "The currency of a liability with transactions cannot change": "لا يمكن تغيير عملة دين عليك له معاملات",
  "A transfer needs two different accounts": "اختر حسابين مختلفين للتحويل",
  "Amount must be a positive whole number of minor units": "أدخل مبلغاً صحيحاً أكبر من صفر",
  "The amount received must be positive": "يجب أن يكون المبلغ الذي وصل أكبر من صفر",
  "Base amount must be a whole number of minor units": "المبلغ بالعملة الأساسية غير صحيح",
  "Expected a positive decimal": "أدخل رقماً أكبر من صفر",
  "Expected a date as YYYY-MM-DD": "اكتب التاريخ هكذا: 2026-01-31",
  "Expected a month as YYYY-MM": "اكتب الشهر هكذا: 2026-01",
  "Expected a 3-letter currency code": "اكتب رمز العملة من 3 أحرف، مثل ILS",
  "Amount cannot be zero": "لا يمكن أن يكون المبلغ صفراً",
  "Interest cannot be more than the payment": "لا يمكن أن تكون الفائدة أكبر من الدفعة",
  "`from` must be on or before `to`": "لا يمكن أن يكون تاريخ البداية بعد تاريخ النهاية",
  "A calendar covers at most 400 days": "اختر مدة لا تزيد على 400 يوم",
  "A rule needs at least one action": "حدد ما تفعله القاعدة",
  "A receivable needs a title": "اكتب عنواناً للدين",
  "A receivable needs a customer": "اكتب اسم من عليه الدين",
  "Metadata must be at most 8 KB of JSON": "البيانات الإضافية أكبر من 8 كيلوبايت",
  "Write what to remember": "اكتب ما تريد أن يتذكّره المساعد",
  "Attach the payment screenshot": "أرفق صورة إثبات الدفع",
  "Enter a number of credits": "أدخل عدد الوحدات",
  "Bucket names are at least 3 characters": "اسم المستودع 3 أحرف على الأقل",
  "The account ID is 32 characters (0-9, a-f): Cloudflare dashboard → R2 → Account details":
    "معرّف الحساب 32 حرفاً (0-9، a-f): لوحة Cloudflare ← R2 ← تفاصيل الحساب",
  "Use lowercase letters, digits and dashes": "استخدم حروفاً إنجليزية صغيرة وأرقاماً وشرطات",
  "Use the bucket's exact name: lowercase letters, digits, dots and hyphens": "اكتب اسم المستودع كما هو: حروف إنجليزية صغيرة وأرقام ونقاط وشرطات",
  "Letters, digits, dots, hyphens, underscores and slashes only": "حروف وأرقام ونقاط وشرطات وشرطات مائلة فقط",
  "Expected YYYY-MM": "اكتب الشهر هكذا: 2026-01",
  "Expected a currency code such as BDT, USD or USDT": "اكتب رمز عملة مثل ILS أو USD أو USDT",

  // Billing
  "This installation isn't billed": "لا يوجد دفع في هذه النسخة، فكل شيء متاح",
  "Stripe isn't set up on this server": "الدفع عبر Stripe غير جاهز بعد",
  "Stripe did not return a portal link": "لم تفتح صفحة إدارة الدفع في Stripe. حاول مرة أخرى",
  "Stripe did not return a checkout page": "لم تفتح صفحة الدفع في Stripe. حاول مرة أخرى",
  "SSLCommerz isn't set up on this server": "الدفع عبر SSLCommerz غير جاهز بعد",
  "Card payments aren't available": "الدفع بالبطاقة غير متاح",
  "You already pay by card. Change or cancel the plan from Manage billing.": "أنت تدفع بالبطاقة الآن. غيّر الباقة أو ألغها من «إدارة الدفع».",
  "Your last card payment didn't go through and may be tried again. Change your card in Manage billing, or cancel there first, so you don't pay twice.":
    "لم تنجح آخر دفعة بالبطاقة، وقد نحاول أخذها مرة أخرى. غيّر البطاقة من «إدارة الدفع»، أو ألغِ الاشتراك من هناك أولًا، حتى لا تدفع مرتين.",
  "This person pays by card, and the card would still be charged. Cancel their subscription in Stripe first.":
    "هذا الشخص يدفع بالبطاقة، وسيستمر أخذ المال منها. ألغِ اشتراكه في Stripe أولًا.",
  "A cancelled subscription cannot be paused": "لا يمكن إيقاف اشتراك ملغى مؤقتاً",
  "This subscription is already cancelled": "هذا الاشتراك ملغى بالفعل",
  "This payment was cancelled": "أُلغيت هذه الدفعة",
  "This payment is already recorded": "هذه الدفعة مسجلة بالفعل",
  "That transaction already settles another payment": "هذه المعاملة محسوبة لدفعة أخرى",
  "A matching transaction is already recorded. Link it to this payment, or record a new one anyway.":
    "توجد معاملة مطابقة مسجلة بالفعل. اربطها بهذه الدفعة، أو سجّل معاملة جديدة على أي حال.",
  "Nothing is scheduled for this commitment": "لا يوجد موعد دفع هنا",
  "Only a scheduled payment can be skipped": "يمكنك ترك الدفعات القادمة فقط",
  "Only a paid or skipped payment can be undone": "يمكنك التراجع فقط عن دفعة دفعتها أو تركتها",
  "Un-post the run to change it": "تراجع عن تسجيل رواتب الشهر أولاً لتعدّلها",
  "Un-post the run before deleting it": "تراجع عن تسجيل رواتب الشهر قبل حذفها",
  "This run is already posted": "رواتب هذا الشهر مسجّلة من قبل",
  "This run is not posted": "رواتب هذا الشهر لم تُسجّل بعد",
  "Only failed or partial runs can be retried": "يمكنك إعادة المحاولة فقط إذا فشل جلب البيانات أو لم يكتمل",
  "The run has no employees": "لا يوجد موظفون في رواتب هذا الشهر",
  "Someone in this run is already paid. Undo their salary payment first.": "دُفع راتب أحد الموظفين في هذا الشهر. ألغِ دفع راتبه أولاً.",
  "This salary is already paid. Undo the payment to change it.": "تم دفع هذا الراتب بالفعل. ألغِ الدفعة لتعديله.",

  "This installation isn't billed; everything is already unlocked": "لا يوجد دفع في هذه النسخة، فكل شيء متاح",
  "That credit pack is no longer offered": "حزمة الوحدات هذه لم تعد متاحة",
  "There's no paid plan to change": "ليست لديك باقة مدفوعة لتغييرها",
  "Could not start the payment; try again": "لم يبدأ الدفع. حاول مرة أخرى",
  "There is no card subscription to manage": "لا يوجد اشتراك بالبطاقة لإدارته",
  "There is no card subscription to change": "لا يوجد اشتراك بالبطاقة لتغييره",

  // Files, captures and imports
  "The file is empty": "الملف فارغ",
  "Files can be at most 12 MB": "الحد الأقصى لحجم الملف 12 ميغابايت",
  "This file is not a valid PDF": "لا يمكن فتح ملف PDF هذا. جرّب ملفاً آخر",
  "This image could not be read. Upload a PNG, JPEG or WebP screenshot or photo.": "لم نستطع قراءة هذه الصورة. ارفع صورة بصيغة PNG أو JPEG أو WebP.",
  "This HEIC photo could not be converted. Upload a screenshot or a JPEG instead (on iPhone: Settings → Camera → Formats → Most Compatible).":
    "لم نستطع فتح صورة HEIC هذه. ارفع صورة شاشة أو صورة JPEG بدلاً منها (في الآيفون: الإعدادات ← الكاميرا ← التنسيقات ← الأكثر توافقاً).",
  "This capture has no file": "لا يوجد ملف في هذه الإضافة",
  "The billing cycle or next renewal date is missing": "لم نعرف كل كم يتجدد الاشتراك أو موعد التجديد القادم",
  "A transaction in this capture was deleted": "حُذفت إحدى معاملات هذه الإضافة",
  "This looks like a transaction that is already recorded. Confirm again with allowDuplicates to post it anyway.":
    "يبدو أن هذه المعاملة مسجّلة من قبل. أكّد مرة أخرى إذا أردت تسجيلها رغم ذلك.",
  "Posted captures cannot be discarded; void their transactions instead": "سُجّلت معاملات هذه الإضافة، فلا يمكن تجاهلها. ألغِ المعاملات نفسها",
  "This item is not a possible duplicate": "هاتان ليستا معاملتين مكررتين",
  "Only recurring or subscription candidates can be tracked": "يمكنك فقط إضافة الدفعات المتكررة والاشتراكات التي اقترحناها",
  "That suggestion was already confirmed or discarded": "سبق أن أكّدت هذا الاقتراح أو تجاهلته",
  "Map the date column": "حدّد عمود التاريخ",
  "Map an amount column, or the debit and credit columns": "حدّد عمود المبلغ، أو عمودي المال الخارج والداخل",
  "This import is still running; wait for it to finish": "ما زلنا نضيف هذا الملف. انتظر حتى ننتهي",
  "This integration is disconnected. Reconnect it with new credentials.": "هذا التطبيق غير مربوط. أعد ربطه ببيانات دخول جديدة.",
  "The stored credentials cannot be decrypted. Reconnect this integration.": "لم نستطع قراءة بيانات الدخول المحفوظة. أعد ربط هذا التطبيق.",

  // Ledger rules the forms can reach
  "A transfer needs a destination account": "اختر الحساب الذي وصل إليه التحويل",
  "That is an income category": "هذا تصنيف دخل",
  "That is an expense category": "هذا تصنيف مصروفات",
  "Required to post": "أكمله لتسجّل المعاملة",
  "Expected a period as YYYY-MM": "اكتب الشهر هكذا: 2026-01",
};

/** "<Record> not found": the adjective agrees with the noun, so each record is written out. */
const NOT_FOUND_AR: Readonly<Record<string, string>> = {
  "API key": "مفتاح الربط غير موجود",
  Account: "الحساب غير موجود",
  Asset: "هذا الشيء غير موجود في ممتلكاتك",
  Attachment: "المرفق غير موجود",
  Budget: "الميزانية غير موجودة",
  Capture: "هذه الإضافة غير موجودة",
  Category: "التصنيف غير موجود",
  Commitment: "الدفعة الثابتة غير موجودة",
  Contribution: "المبلغ المضاف غير موجود",
  Conversation: "المحادثة غير موجودة",
  Counterparty: "الشخص أو الشركة غير موجود",
  Employee: "الموظف غير موجود",
  File: "الملف غير موجود",
  Goal: "الهدف غير موجود",
  Image: "الصورة غير موجودة",
  Import: "الملف المرفوع غير موجود",
  "Inbox item": "لم نجد هذا في صفحة المراجعة",
  Integration: "التطبيق المربوط غير موجود",
  Investment: "الاستثمار غير موجود",
  Invitation: "الدعوة غير موجودة",
  Liability: "الدين غير موجود",
  "Linked transaction": "المعاملة المرتبطة غير موجودة",
  Member: "العضو غير موجود",
  Membership: "العضوية غير موجودة",
  Memory: "الملاحظة غير موجودة",
  Message: "الرسالة غير موجودة",
  Occurrence: "الدفعة غير موجودة",
  "Parent category": "التصنيف الرئيسي غير موجود",
  "Payroll item": "الراتب غير موجود",
  "Payroll run": "رواتب هذا الشهر غير موجودة",
  Project: "المشروع غير موجود",
  Receivable: "الدين غير موجود",
  Report: "التقرير غير موجود",
  Rule: "القاعدة غير موجودة",
  Subscription: "الاشتراك غير موجود",
  Suggestion: "الاقتراح غير موجود",
  "Support request": "طلب الدعم غير موجود",
  "Sync run": "عملية جلب البيانات غير موجودة",
  Transaction: "المعاملة غير موجودة",
  User: "المستخدم غير موجود",
  Valuation: "القيمة غير موجودة",
  Webhook: "رابط الاستقبال غير موجود",
  Workspace: "الدفتر غير موجود",
};

/** "A loan cannot be money in": the transaction type as a definite noun, with its verb. */
const TYPE_CANNOT_BE_AR: Readonly<Record<string, string>> = {
  expense: "لا يمكن أن يكون المصروف",
  income: "لا يمكن أن يكون الدخل",
  transfer: "لا يمكن أن يكون التحويل",
  refund: "لا يمكن أن يكون المبلغ الذي رجع",
  adjustment: "لا يمكن أن يكون تصحيح الرصيد",
  investment: "لا يمكن أن يكون الاستثمار",
  "asset purchase": "لا يمكن أن يكون شراء الممتلكات",
  "debt payment": "لا يمكن أن يكون سداد الدين",
  loan: "لا يمكن أن يكون القرض",
  equity: "لا يمكن أن يكون مال صاحب العمل",
};

/** Interpolated messages: `$1`, `$2` are the captured values, kept as they are. */
export const ERROR_PATTERNS_AR: ReadonlyArray<readonly [RegExp, string]> = [
  [/^Paying with (?:card \(Stripe\)|SSLCommerz) isn't available$/, "طريقة الدفع هذه غير متاحة"],
  [/^No monthly price in (\S+) is set for (.+)$/, "لا يوجد سعر شهري بعملة $1 لباقة $2"],
  [/^No yearly price in (\S+) is set for (.+)$/, "لا يوجد سعر سنوي بعملة $1 لباقة $2"],
  [
    /^(.+)'s salary for (\S+) is already in your transactions\. Don't pay it again\. To post a payroll run, make their deductions equal to their full salary\.$/,
    "راتب $1 عن $2 موجود في معاملاتك. لا تدفعه مرة أخرى. لتسجيل رواتب الشهر، اجعل الخصومات تساوي الراتب كاملًا.",
  ],
  [
    /^(.+)'s salary for (\S+) is already recorded as paid in Commitments\. Undo that payment there first\.$/,
    "راتب $1 عن $2 مسجّل أنه مدفوع في الدفعات الثابتة. ألغِ تلك الدفعة من هناك أولًا.",
  ],
  [/^Two credit packs are called "(.+)"$/, 'يوجد حزمتان باسم "$1"'],
  [
    /^Your (.+) plan is already paid until (\S+)\. Pay by card after that day, so you don't lose the time you paid for\.$/,
    "باقتك $1 مدفوعة حتى $2. ادفع بالبطاقة بعد هذا اليوم، حتى لا تضيع عليك المدة التي دفعت ثمنها.",
  ],
  [
    /^Your (.+) plan is already paid until (\S+)\. Change to another plan after that day, so you don't lose the time you paid for\.$/,
    "باقتك $1 مدفوعة حتى $2. غيّر الباقة بعد هذا اليوم، حتى لا تضيع عليك المدة التي دفعت ثمنها.",
  ],
  [
    /^Your (.+) plan has no end date, so there is nothing to pay for\. Ask an admin if you want to change it\.$/,
    "باقتك $1 ليس لها تاريخ انتهاء، فلا يوجد ما تدفعه. إذا أردت تغييرها، اطلب ذلك من مدير المنصة.",
  ],
  [
    /^Your card subscription couldn't be cancelled \((.+)\)\. Try again, or cancel it in Plan & billing first\.$/s,
    "لم نستطع إلغاء الاشتراك المدفوع بالبطاقة ($1). حاول مرة أخرى، أو ألغِه أولًا من «الباقة والدفع».",
  ],
  [/^Could not connect to (.+?): (.+)$/s, "لم نستطع الاتصال بـ $1: $2"],
  [/^(.+) does not sync; it receives webhooks$/, "$1 يرسل البيانات وحده، ولا داعي لجلبها"],
  [/^This import is (?:\w+); its mapping can no longer change$/, "لا يمكن تغيير الأعمدة الآن"],
  [/^Preview the import before committing it \(it is \w+\)$/, "راجع البيانات قبل إضافتها"],
  [/^File storage isn't working: (.+)$/s, "لم نستطع حفظ الملفات: $1"],
  [/^Couldn't save the file: (.+)$/s, "لم نستطع حفظ الملف: $1"],
  [
    /^([\d,]+) files are stored in this bucket and won't open without these settings\..+$/,
    "يوجد $1 ملف في مكان التخزين هذا، ولن تفتح بدون هذه الإعدادات. انسخها إلى تخزين الخادم أولًا، أو احذف الإعدادات على أي حال.",
  ],
  [
    /^([\d,]+) files are in the bucket you use now and won't open from a different one\..+$/,
    "يوجد $1 ملف في مكان التخزين الحالي، ولن تفتح من مكان آخر. أبقِ المكان الحالي. إذا نسختها بنفسك إلى المكان الجديد، فاحذف هذه الإعدادات أولًا ثم احفظ الجديدة.",
  ],
  [/^Invalid credentials: (.+)$/s, "بيانات الدخول غير صحيحة: $1"],
  [/^Invalid config: (.+)$/s, "الإعدادات غير صحيحة: $1"],
  [/^Unsupported file type (.+)$/, "نوع الملف $1 غير مدعوم"],
  [/^Unknown integration provider "(.+)"$/, 'لا نعرف التطبيق "$1"'],
  [/^(.+) is coming soon and cannot be connected yet$/, "ربط $1 غير متاح بعد، وسيتوفر قريباً"],
  [/^(.+) does not use webhooks$/, "$1 لا يرسل البيانات تلقائياً"],
  [/^(.+) cannot send test events$/, "لا يمكن إرسال عملية تجريبية من $1"],
  [/^"(.+)" \(mapped to (.+)\) is not a column in this file$/, 'العمود "$1" (الذي اخترته لـ $2) غير موجود في هذا الملف'],
  [/^Choose the account (.+) records land in$/, "اختر الحساب الذي تُسجّل فيه معاملات $1"],
  [/^Choose the account to pay (.+) from$/, "اختر الحساب الذي سيُدفع منه إلى $1"],
  [/^Choose the account (.+) was paid from$/, "اختر الحساب الذي دُفع منه راتب $1"],
  [/^Enter the amount paid in (.+)$/, "أدخل المبلغ المدفوع بعملة $1"],
  [/^No (\S+)→(\S+) exchange rate for (.+)\. Add one in Settings → Currency\.$/, "لا يوجد سعر صرف من $1 إلى $2 بتاريخ $3. أضفه من الإعدادات ← العملة."],
  [
    /^No (\S+)→(\S+) exchange rate for (.+)\. Add one in Settings → Currency, or enter the converted amount\.$/,
    "لا يوجد سعر صرف من $1 إلى $2 بتاريخ $3. أضفه من الإعدادات ← العملة، أو أدخل المبلغ بعد التحويل.",
  ],
  [
    /^(.+) has (\d+) linked transactions?\. Void them too, or mark it as sold or disposed instead\.$/,
    "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو سجّل أنك بعته أو تخلّصت منه.",
  ],
  [
    /^(.+) has (\d+) linked transactions?\. Void them too, or close the investment instead\.$/,
    "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو أغلق الاستثمار.",
  ],
  [/^(.+) has (\d+) linked transactions?\. Void them too, or cancel the liability instead\.$/, "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو ألغِ الدين."],
  [/^(.+) has (\d+) linked transactions?\. Void them too, or cancel it instead\.$/, "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو ألغِ الدين."],
  [
    /^The principal part \((.+)\) is more than the outstanding (.+)\. Record the difference as interest or pay less\.$/,
    "ما ستدفعه من الدين ($1) أكبر من الباقي عليك $2. سجّل الفرق كفائدة أو ادفع أقل.",
  ],
  [
    /^The money received \((.+)\) is more than what is still owed \((.+)\)\. Enter (.+) as still owed, then record what was already paid back\.$/,
    "المال الذي استلمته ($1) أكبر من الباقي عليك ($2). اكتب أن الباقي عليك $3، ثم سجّل ما دفعته من قبل.",
  ],
  [
    /^The cost basis released \((.+)\) is more than what is still invested \((.+)\)$/,
    "المبلغ الذي دفعته في الجزء المباع ($1) أكبر من الباقي في الاستثمار ($2)",
  ],
  [/^That is more than the (.+) this goal holds$/, "هذا أكبر من المبلغ الموجود في هذا الهدف $1"],
  [/^(.+) has already been received; the amount cannot be less$/, "استلمت $1 من قبل، فلا يمكن أن يكون المبلغ أقل منه"],
  [/^(.+) is already sold$/, "سبق أن سجّلت بيع $1"],
  [/^(.+) is already disposed$/, "سبق أن سجّلت أنك تخلّصت من $1"],
  [/^This capture is already posted$/, "سُجّلت هذه الإضافة من قبل"],
  [/^This capture is already confirmed$/, "أكّدت هذه الإضافة من قبل"],
  [/^This capture is already discarded$/, "تجاهلت هذه الإضافة من قبل"],
  [/^This capture is already failed$/, "لم نستطع قراءة هذه الإضافة"],
  [/^This invitation was already accepted$/, "قُبلت هذه الدعوة بالفعل"],
  [/^This invitation was already revoked$/, "أُلغيت هذه الدعوة من قبل"],
  [/^This invitation was already expired$/, "انتهت مدة هذه الدعوة"],
  [
    /^This invitation is for (.+), but you are signed in as (.+)\. Sign in with the invited address to accept it\.$/,
    "هذه الدعوة لـ $1، وأنت الآن داخل بالبريد $2. ادخل بالبريد الذي وصلته الدعوة لتقبلها.",
  ],
  [/^There is no sheet called "(.+)"\. Sheets: (.+)$/, 'لا توجد ورقة باسم "$1". الأوراق: $2'],
  [/^This file has more than (.+) rows\. Split it and import the parts\.$/, "في هذا الملف أسطر كثيرة (الحد الأقصى $1). قسّمه إلى ملفات أصغر وارفعها."],
  [/^This pack has no price in (.+)$/, "لا يوجد سعر لهذه الحزمة بعملة $1"],
  [/^(.+) is archived$/, "$1 مخفي"],
  [/^(.+) is cancelled$/, "$1 ملغى"],
  [/^(.+) is already paid$/, "$1 مدفوع بالفعل"],
  [/^(.+) is closed\. Reopen it to record money moving\.$/, "$1 مغلق. أعد فتحه لتسجيل حركة الأموال."],
  [/^(.+) needs to verify their email address before they can own a workspace$/, "يجب أن يؤكّد $1 بريده الإلكتروني قبل أن يستلم الدفتر"],
  [/^(.+) is already a member of this workspace$/, "$1 عضو في هذا الدفتر من قبل"],
  [/^(.+) is already paid for (.+)$/, "تم دفع راتب $1 عن $2 بالفعل"],
  [/^(.+) has no salary payment for (.+)$/, "لا توجد دفعة راتب لـ $1 عن $2"],
  [/^There is already a payroll run for (.+)$/, "رواتب $1 موجودة من قبل"],
  [/^No employees are active in (.+)$/, "لا يوجد موظفون يعملون في $1"],
  [/^That is more than the (.+) still owed$/, "هذا المبلغ أكبر من الباقي، وهو $1"],
  [/^You can only view "(.+)", so this key can't change it$/, 'أنت مشاهد فقط في "$1"، لذلك لا يمكن لهذا المفتاح التعديل فيه'],
  [/^Rate limit: (\d+) requests a minute per key$/, "طلبات كثيرة. الحد لكل مفتاح في الدقيقة: $1"],
  [
    /^The assistant can keep (\d+) notes\. Remove some in Settings → AI first\.$/,
    "وصل المساعد إلى الحد الأقصى من الملاحظات ($1). احذف بعضها من الإعدادات ← الذكاء الاصطناعي أولاً.",
  ],
  [/^Your (.+) plan includes ([\d,]+) workspaces?\. Upgrade your plan to create more\.$/, "عدد الدفاتر في باقة $1: $2. انتقل إلى باقة أكبر لتضيف المزيد."],
  [
    /^The (.+) plan allows ([\d,]+) (?:person|people) per workspace, open invitations included \(([\d,]+) now\)\. The workspace owner can upgrade to add more\.$/,
    "أقصى عدد للأشخاص في كل دفتر في باقة $1 هو $2، مع الدعوات التي لم تُقبل بعد (العدد الآن $3). يمكن لصاحب الدفتر الانتقال إلى باقة أكبر.",
  ],
  [
    /^This file would go over the (.+) of storage on the (.+) plan \((.+) used\)\. Upgrade the plan or delete files you no longer need\.$/,
    "لا يوجد مكان كافٍ لهذا الملف. مساحة الملفات في باقة $2 هي $1، والمستخدم منها $3. انتقل إلى باقة أكبر أو احذف ملفات لا تحتاجها.",
  ],
  [
    /^API keys and AI agents \(MCP\) aren't included in the (.+) plan\. Upgrade to Pro to use them\.$/,
    "ربط البرامج ومساعدات الذكاء الاصطناعي (MCP) غير متاح في باقة $1. انتقل إلى Pro لاستخدامه.",
  ],
  [
    /^Bank, wallet and app connections aren't included in the (.+) plan\. Upgrade to Pro to connect them\.$/,
    "ربط البنوك والمحافظ والتطبيقات غير متاح في باقة $1. انتقل إلى Pro لاستخدامه.",
  ],
  [/^Invalid input: expected (.+), received (.+)$/, "القيمة غير صحيحة (المطلوب $1، والموجود $2)"],
];

/**
 * The message as the user should read it. English (or an unknown message) is
 * returned untouched, so nothing changes for English users or for messages that
 * have no translation yet.
 */
export function translateErrorMessage(message: string, locale: Locale = DEFAULT_LOCALE): string {
  if (locale !== "ar-PS" || !message) return message;
  if (Object.hasOwn(ERROR_MESSAGES_AR, message)) return ERROR_MESSAGES_AR[message] as string;
  const missing = /^(.+?) not found(?: in this workspace)?$/.exec(message);
  if (missing && Object.hasOwn(NOT_FOUND_AR, missing[1] as string)) {
    return `${NOT_FOUND_AR[missing[1] as string]}${message.endsWith("in this workspace") ? " في هذا الدفتر" : ""}`;
  }
  const direction = /^An? (.+) cannot be money (in|out)$/.exec(message);
  const type = direction?.[1]?.replaceAll("_", " ");
  if (type && Object.hasOwn(TYPE_CANNOT_BE_AR, type)) return `${TYPE_CANNOT_BE_AR[type]} ${direction?.[2] === "in" ? "مالاً داخلاً" : "مالاً خارجاً"}`;
  for (const [pattern, replacement] of ERROR_PATTERNS_AR) {
    if (pattern.test(message)) return message.replace(pattern, replacement);
  }
  return providerMessageArabic(message);
}
