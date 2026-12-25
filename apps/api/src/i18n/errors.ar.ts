import { DEFAULT_LOCALE, type Locale } from "./locale.js";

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
  "You do not have permission to do that": "ليست لديك صلاحية للقيام بذلك",
  "Sign in to continue": "سجّل الدخول للمتابعة",
  "Too many requests, try again shortly": "طلبات كثيرة جداً، حاول مرة أخرى بعد قليل",
  "Something went wrong. It has been logged.": "حدث خطأ ما. تم تسجيله.",
  "A record with these details already exists": "يوجد سجل بهذه التفاصيل بالفعل",
  "A referenced record does not exist or is still in use": "السجل المرتبط غير موجود أو ما زال مستخدماً",
  "The change would break a ledger rule": "هذا التغيير يخالف قاعدة في دفتر الحسابات",
  "Invalid identifier or value": "معرّف أو قيمة غير صالحة",
  "Invalid request": "طلب غير صالح",
  "Invalid input": "إدخال غير صالح",
  Required: "مطلوب",
  "Invalid webhook signature": "توقيع الـ webhook غير صالح",
  "Invalid cron secret": "سر المهمة المجدولة غير صالح",
  "This API key is invalid, revoked or expired": "مفتاح الـ API غير صالح أو ملغى أو منتهي الصلاحية",
  "Missing API key. Send it as Authorization: Bearer ew_live_…": "مفتاح الـ API مفقود. أرسله في الترويسة Authorization: Bearer ew_live_…",
  "This account is suspended": "هذا الحساب موقوف",
  "The copilot is for signed-in people": "المساعد الذكي مخصص للأشخاص المسجّلين الدخول",
  "Only a signed-in person can do this": "يمكن للشخص المسجّل الدخول فقط القيام بذلك",
  "Platform administrators only": "لمديري المنصة فقط",
  "You are not a member of that workspace": "لست عضواً في مساحة العمل هذه",

  "This request did not come from the app. Reload the page and try again.": "لم يصدر هذا الطلب من التطبيق. أعد تحميل الصفحة وحاول مرة أخرى.",
  "Type the email address of your account exactly to confirm": "اكتب البريد الإلكتروني لحسابك كما هو للتأكيد",
  "Delete your own account from Settings → Data & account": "احذف حسابك من الإعدادات ← البيانات والحساب",
  "Unknown timezone": "منطقة زمنية غير معروفة",
  "Currency must be a three-letter ISO code": "يجب أن تكون العملة رمز ISO من ثلاثة أحرف",
  "Expected income needs an income category": "اختر تصنيف دخل للمال الذي تنتظر استلامه",
  "That is an income category; choose an expense category": "هذا تصنيف دخل، اختر تصنيف مصروف",
  "Admins can change members and viewers, and only to member or viewer": "المدير يقدر يغيّر دور العضو أو المشاهد فقط، وإلى عضو أو مشاهد فقط",
  "You can't change this person's role": "لا يمكنك تغيير دور هذا الشخص",
  "You can't leave your only workspace. Create another one first.": "هذا دفترك الوحيد ولا يمكنك الخروج منه. أنشئ دفترًا آخر أولًا.",
  "Admins can invite members and viewers. Only the owner can add admins.": "المدير يقدر يدعو أعضاء ومشاهدين. المالك فقط يضيف المديرين.",
  "You can't invite people with that role": "لا يمكنك دعوة أشخاص بهذا الدور",
  "This connection has no webhook secret; rotate the webhook to create one": "لا توجد كلمة سر لهذا الربط. أنشئ كلمة سر جديدة.",
  "Webhook runs are retried by the sender; sync the integration instead": "هذه البيانات يعيد إرسالها المصدر. اضغط «تحديث» على الربط.",
  "This import is already running": "هذا الملف يُضاف الآن",
  "Attach a file in the `file` field": "أرفق ملفًا",
  "Attach the statement in the `file` field": "أرفق كشف الحساب",
  "Attach a screenshot, photo or PDF in the `file` field": "أرفق لقطة شاشة أو صورة أو ملف PDF",
  "The file isn't in the bucket any more.": "الملف لم يعد موجودًا في مكان التخزين.",
  "This file is in the bucket named in the server's .env (S3_BUCKET), which is no longer set":
    "هذا الملف محفوظ في مكان تخزين محدد في إعدادات الخادم (S3_BUCKET) ولم يعد موجودًا",
  "This file is in the bucket that was set up in Admin → Storage, which has since been removed. Save those settings again to open it":
    "هذا الملف محفوظ في مكان تخزين تم حذفه من الإدارة ← التخزين. احفظ إعداداته من جديد لتفتحه",

  // Workspaces, roles and teams
  "Viewers can't make changes": "المشاهدون لا يمكنهم إجراء تغييرات",
  "Viewers can look but not change anything": "المشاهد يمكنه الاطلاع فقط دون تغيير أي شيء",
  "Only the owner can transfer ownership": "المالك وحده يمكنه نقل الملكية",
  "Only the owner can delete this workspace": "المالك وحده يمكنه حذف مساحة العمل هذه",
  "You can't change your own role": "لا يمكنك تغيير دورك بنفسك",
  "The owner's role can't be changed. The owner can transfer ownership instead.": "لا يمكن تغيير دور المالك. يمكن للمالك نقل الملكية بدلاً من ذلك.",
  "The owner can't be removed from their workspace": "لا يمكن إزالة المالك من مساحة عمله",
  "Admins can remove members and viewers only": "يمكن للمديرين إزالة الأعضاء والمشاهدين فقط",
  "Transfer ownership to someone else before you leave this workspace": "انقل الملكية إلى شخص آخر قبل مغادرة مساحة العمل",
  "To remove yourself, leave the workspace instead": "لإزالة نفسك، غادر مساحة العمل بدلاً من ذلك",
  "Verify your email address first, then open the invitation link again.": "أكّد بريدك الإلكتروني أولاً، ثم افتح رابط الدعوة مرة أخرى.",
  "This invitation has already been used. Ask for a new one if you still need access.":
    "استُخدمت هذه الدعوة بالفعل. اطلب دعوة جديدة إن كنت ما زلت بحاجة إلى الوصول.",
  "This invitation has expired. Ask the person who invited you to send a new one.": "انتهت صلاحية هذه الدعوة. اطلب من الشخص الذي دعاك إرسال دعوة جديدة.",
  "This invitation was withdrawn. Ask for a new one if you still need access.": "تم سحب هذه الدعوة. اطلب دعوة جديدة إن كنت ما زلت بحاجة إلى الوصول.",
  "This invitation changed meanwhile. Reload and try again.": "تغيّرت هذه الدعوة في هذه الأثناء. أعد التحميل وحاول مرة أخرى.",
  "This person's role changed meanwhile. Reload and try again.": "تغيّر دور هذا الشخص في هذه الأثناء. أعد التحميل وحاول مرة أخرى.",
  "Ownership changed meanwhile. Reload and try again.": "تغيّرت الملكية في هذه الأثناء. أعد التحميل وحاول مرة أخرى.",
  "You already own this workspace": "أنت تملك مساحة العمل هذه بالفعل",
  "You own workspaces other people still use. Transfer their ownership or delete them before deleting your account.":
    "تملك مساحات عمل يستخدمها آخرون. انقل ملكيتها أو احذفها قبل حذف حسابك.",
  "This person owns workspaces other people still use. Those need a new owner (or to be deleted) first.":
    "يملك هذا الشخص مساحات عمل يستخدمها آخرون. تحتاج إلى مالك جديد (أو حذفها) أولاً.",
  "You can't delete your only workspace. Create another one first, or delete your account instead.":
    "لا يمكنك حذف مساحة عملك الوحيدة. أنشئ أخرى أولاً، أو احذف حسابك بدلاً من ذلك.",
  "Type the workspace name exactly as shown to confirm": "اكتب اسم مساحة العمل كما هو معروض للتأكيد",
  "Projects exist only in business workspaces.": "المشاريع موجودة فقط في مساحات العمل التجارية.",
  "Project budgets belong to business workspaces": "ميزانيات المشاريع تخص مساحات العمل التجارية",
  "This is available in business workspaces": "هذه الميزة متاحة في مساحات العمل التجارية",

  // Connections and imports
  "Reconnect this integration first": "أعد ربط هذا التكامل أولاً",
  "Reconnect this integration before syncing it": "أعد ربط هذا التكامل قبل مزامنته",
  "Account not found in this workspace": "الحساب غير موجود في مساحة العمل هذه",
  "This is not a CSV or .xlsx file": "هذا الملف ليس بصيغة CSV أو xlsx",
  "Old .xls workbooks are not supported. Save the file as .xlsx or CSV and upload it again.":
    "ملفات .xls القديمة غير مدعومة. احفظ الملف بصيغة .xlsx أو CSV وارفعه مرة أخرى.",
  "PDF statements are extracted by AI capture. Upload the PDF there, or export CSV/Excel from your bank.":
    "كشوف PDF تُستخرج عبر التقاط الذكاء الاصطناعي. ارفع ملف PDF هناك، أو صدّر ملف CSV أو Excel من بنكك.",
  "This Excel file could not be read. Save it again as .xlsx (or export CSV) and retry.":
    "تعذّر قراءة ملف Excel هذا. احفظه مرة أخرى بصيغة .xlsx (أو صدّره CSV) وأعد المحاولة.",
  "The workbook has no sheets": "المصنف لا يحتوي على أوراق",
  "No rows found under the header row": "لم تُوجد صفوف تحت صف العناوين",
  "Could not find a header row. The first row should name the columns (Date, Description, Amount…).":
    "تعذّر العثور على صف العناوين. يجب أن يسمّي الصف الأول الأعمدة (التاريخ، الوصف، المبلغ…).",
  "Choose the account and map the columns first": "اختر الحساب وطابق الأعمدة أولاً",
  "Every file is already there": "كل الملفات موجودة بالفعل",
  "Paste the secret access key": "الصق المفتاح السري للوصول",
  "Paste the whole secret access key": "الصق المفتاح السري للوصول كاملاً",
  "Paste the whole access key ID": "الصق معرّف مفتاح الوصول كاملاً",

  // Money and ledger
  "A voided transaction cannot be edited": "لا يمكن تعديل معاملة ملغاة",
  "That transaction was voided": "تم إلغاء هذه المعاملة",
  "That transaction is already voided": "هذه المعاملة ملغاة بالفعل",
  "The purchase transaction was voided": "تم إلغاء معاملة الشراء",
  "A manual payment with this reference is already recorded": "سُجّلت دفعة يدوية بهذا المرجع بالفعل",
  "The end date is before the start date": "تاريخ الانتهاء قبل تاريخ البداية",
  "A valuation cannot be dated in the future": "لا يمكن أن يكون تاريخ التقييم في المستقبل",
  "The due date is before the issue date": "تاريخ الاستحقاق قبل تاريخ الإصدار",
  "The next renewal date must come after the purchase": "يجب أن يأتي تاريخ التجديد القادم بعد الشراء",
  "The next due date is after the end date": "تاريخ الاستحقاق القادم بعد تاريخ الانتهاء",
  "This schedule has no more due dates. Change its end date to resume it.": "لم يعد لهذه الجدولة مواعيد استحقاق. غيّر تاريخ انتهائها لاستئنافها.",
  "This item does not name two transactions": "هذا البند لا يشير إلى معاملتين",
  "Money lent is a loan receivable, not an invoice": "المال المُقرَض مستحق قرض وليس فاتورة",
  "Give the name, amount and next date to track this": "أدخل الاسم والمبلغ والتاريخ القادم لتتبّع هذا",
  "Enter what it sold for": "أدخل سعر البيع",
  "Enter the purchase price to record the payment": "أدخل سعر الشراء لتسجيل الدفعة",
  "Deductions cannot be more than gross pay": "لا يمكن أن تتجاوز الاستقطاعات إجمالي الراتب",
  "Choose two different accounts": "اختر حسابين مختلفين",
  "Choose the account this was paid from": "اختر الحساب الذي دُفع منه هذا المبلغ",
  "Choose the account this money moved through": "اختر الحساب الذي مرّ عبره هذا المبلغ",
  "Budgets track spending: choose an expense category": "الميزانيات تتبع الإنفاق: اختر فئة مصروفات",
  "A transfer needs the account the money went to": "التحويل يحتاج إلى الحساب الذي وصل إليه المال",
  "A transaction can have at most 10 attachments": "يمكن أن يكون للمعاملة 10 مرفقات كحد أقصى",
  "A sale cannot be dated in the future": "لا يمكن أن يكون تاريخ البيع في المستقبل",
  "A receivable's category must be an income category": "يجب أن تكون فئة المستحق فئة دخل",
  "A liability's category must be an expense category": "يجب أن تكون فئة الالتزام فئة مصروفات",
  "A custom report needs a start and an end date": "التقرير المخصص يحتاج إلى تاريخ بداية وتاريخ نهاية",
  "A rate needs two different currencies": "سعر الصرف يحتاج إلى عملتين مختلفتين",
  "There are no proceeds to record": "لا توجد متحصلات لتسجيلها",
  "A category cannot be its own parent": "لا يمكن أن تكون الفئة أباً لنفسها",
  "Posted captures cannot be discarded": "لا يمكن تجاهل الالتقاطات المرحّلة",
  "This capture is still being read": "ما زال يُقرأ هذا الالتقاط",
  "This goal is archived": "هذا الهدف مؤرشف",
  "The currency of an account with transactions cannot change": "لا يمكن تغيير عملة حساب فيه معاملات",
  "The currency of an asset with transactions cannot change": "لا يمكن تغيير عملة أصل فيه معاملات",
  "The currency of an investment with transactions cannot change": "لا يمكن تغيير عملة استثمار فيه معاملات",
  "The currency of a receivable with payments cannot change": "لا يمكن تغيير عملة مستحق فيه دفعات",
  "The currency of a liability with transactions cannot change": "لا يمكن تغيير عملة التزام فيه معاملات",
  "A transfer needs two different accounts": "التحويل يحتاج إلى حسابين مختلفين",
  "Amount must be a positive whole number of minor units": "يجب أن يكون المبلغ عدداً صحيحاً موجباً",
  "The amount received must be positive": "يجب أن يكون المبلغ المستلم موجباً",
  "Base amount must be a whole number of minor units": "يجب أن يكون المبلغ الأساسي عدداً صحيحاً",
  "Expected a positive decimal": "متوقع رقم عشري موجب",
  "Expected a date as YYYY-MM-DD": "متوقع تاريخ بصيغة YYYY-MM-DD",
  "Expected a month as YYYY-MM": "متوقع شهر بصيغة YYYY-MM",
  "Expected a 3-letter currency code": "متوقع رمز عملة من 3 أحرف",
  "Amount cannot be zero": "لا يمكن أن يكون المبلغ صفراً",
  "Interest cannot be more than the payment": "لا يمكن أن تتجاوز الفائدة الدفعة",
  "`from` must be on or before `to`": "يجب أن يكون التاريخ «من» قبل التاريخ «إلى» أو مساوياً له",
  "A calendar covers at most 400 days": "التقويم يغطي 400 يوم كحد أقصى",
  "A rule needs at least one action": "القاعدة تحتاج إلى إجراء واحد على الأقل",
  "A receivable needs a title": "المستحق يحتاج إلى عنوان",
  "A receivable needs a customer": "المستحق يحتاج إلى عميل",
  "Metadata must be at most 8 KB of JSON": "يجب ألا تتجاوز البيانات الوصفية 8 كيلوبايت",
  "Write what to remember": "اكتب ما تريد تذكّره",
  "Attach the payment screenshot": "أرفق لقطة شاشة الدفع",
  "Enter a number of credits": "أدخل عدد الوحدات",
  "Bucket names are at least 3 characters": "أسماء الحاويات 3 أحرف على الأقل",
  "The account ID is 32 characters (0-9, a-f): Cloudflare dashboard → R2 → Account details":
    "معرّف الحساب 32 حرفاً (0-9، a-f): لوحة Cloudflare ← R2 ← تفاصيل الحساب",
  "Use lowercase letters, digits and dashes": "استخدم حروفاً إنجليزية صغيرة وأرقاماً وشرطات",
  "Use the bucket's exact name: lowercase letters, digits, dots and hyphens": "استخدم الاسم الدقيق للحاوية: حروف صغيرة وأرقام ونقاط وشرطات",
  "Letters, digits, dots, hyphens, underscores and slashes only": "حروف وأرقام ونقاط وشرطات وشرطات مائلة فقط",
  "Expected YYYY-MM": "متوقع YYYY-MM",
  "Expected a currency code such as BDT, USD or USDT": "متوقع رمز عملة مثل BDT أو USD أو USDT",

  // Billing
  "This installation isn't billed": "هذه النسخة غير مفوترة",
  "Stripe isn't set up on this server": "Stripe غير مُعد على هذا الخادم",
  "Stripe did not return a portal link": "لم يُرجع Stripe رابط بوابة الفوترة",
  "Stripe did not return a checkout page": "لم يُرجع Stripe صفحة الدفع",
  "SSLCommerz isn't set up on this server": "SSLCommerz غير مُعد على هذا الخادم",
  "Card payments aren't available": "الدفع بالبطاقة غير متاح",
  "You already pay by card. Change or cancel the plan from Manage billing.": "أنت تدفع بالبطاقة بالفعل. غيّر الخطة أو ألغها من إدارة الفوترة.",
  "A cancelled subscription cannot be paused": "لا يمكن إيقاف اشتراك ملغى مؤقتاً",
  "This subscription is already cancelled": "هذا الاشتراك ملغى بالفعل",
  "This payment was cancelled": "أُلغيت هذه الدفعة",
  "This payment is already recorded": "هذه الدفعة مسجلة بالفعل",
  "That transaction already settles another payment": "هذه المعاملة تسدد دفعة أخرى بالفعل",
  "A matching transaction is already recorded. Link it to this payment, or record a new one anyway.":
    "توجد معاملة مطابقة مسجلة بالفعل. اربطها بهذه الدفعة، أو سجّل معاملة جديدة على أي حال.",
  "Nothing is scheduled for this commitment": "لا شيء مجدول لهذا الالتزام",
  "Only a scheduled payment can be skipped": "يمكن تخطي الدفعة المجدولة فقط",
  "Only a paid or skipped payment can be undone": "يمكن التراجع عن الدفعة المدفوعة أو المتخطاة فقط",
  "Un-post the run to change it": "ألغِ ترحيل المسير لتعديله",
  "Un-post the run before deleting it": "ألغِ ترحيل المسير قبل حذفه",
  "This run is already posted": "تم ترحيل هذا المسير بالفعل",
  "This run is not posted": "هذا المسير غير مُرحّل",
  "Only failed or partial runs can be retried": "يمكن إعادة محاولة عمليات المزامنة الفاشلة أو الجزئية فقط",
  "The run has no employees": "مسير الرواتب لا يحتوي على موظفين",
  "Someone in this run is already paid. Undo their salary payment first.": "تم دفع راتب أحد الأشخاص في هذا المسير بالفعل. ألغِ دفع راتبه أولاً.",
  "This salary is already paid. Undo the payment to change it.": "تم دفع هذا الراتب بالفعل. ألغِ الدفعة لتعديله.",

  "This installation isn't billed; everything is already unlocked": "هذه النسخة غير مفوترة، وكل الميزات متاحة بالفعل",
  "That credit pack is no longer offered": "لم تعد باقة الوحدات هذه متاحة",
  "There's no paid plan to change": "لا توجد خطة مدفوعة لتغييرها",
  "Could not start the payment; try again": "تعذّر بدء الدفع، حاول مرة أخرى",
  "There is no card subscription to manage": "لا يوجد اشتراك بالبطاقة لإدارته",
  "There is no card subscription to change": "لا يوجد اشتراك بالبطاقة لتغييره",

  // Files, captures and imports
  "The file is empty": "الملف فارغ",
  "Files can be at most 12 MB": "الحد الأقصى لحجم الملف 12 ميغابايت",
  "This file is not a valid PDF": "هذا الملف ليس ملف PDF صالحاً",
  "This image could not be read. Upload a PNG, JPEG or WebP screenshot or photo.": "تعذّرت قراءة هذه الصورة. ارفع لقطة شاشة أو صورة بصيغة PNG أو JPEG أو WebP.",
  "This HEIC photo could not be converted. Upload a screenshot or a JPEG instead (on iPhone: Settings → Camera → Formats → Most Compatible).":
    "تعذّر تحويل صورة HEIC هذه. ارفع لقطة شاشة أو صورة JPEG بدلاً منها (على iPhone: الإعدادات ← الكاميرا ← التنسيقات ← الأكثر توافقاً).",
  "This capture has no file": "لا يوجد ملف لهذا الالتقاط",
  "The billing cycle or next renewal date is missing": "دورة الفوترة أو تاريخ التجديد القادم غير محدد",
  "A transaction in this capture was deleted": "حُذفت معاملة من هذا الالتقاط",
  "This looks like a transaction that is already recorded. Confirm again with allowDuplicates to post it anyway.":
    "تبدو هذه معاملة مسجلة بالفعل. أكّد مرة أخرى إن أردت ترحيلها على أي حال.",
  "Posted captures cannot be discarded; void their transactions instead": "لا يمكن تجاهل الالتقاطات المرحّلة؛ ألغِ معاملاتها بدلاً من ذلك",
  "This item is not a possible duplicate": "هذا البند ليس تكراراً محتملاً",
  "Only recurring or subscription candidates can be tracked": "يمكن تتبّع البنود المتكررة أو الاشتراكات المقترحة فقط",
  "That suggestion was already confirmed or discarded": "تم تأكيد هذا الاقتراح أو تجاهله بالفعل",
  "Map the date column": "حدّد عمود التاريخ",
  "Map an amount column, or the debit and credit columns": "حدّد عمود المبلغ، أو عمودي المدين والدائن",
  "This import is still running; wait for it to finish": "ما زال هذا الاستيراد جارياً، انتظر حتى ينتهي",
  "This integration is disconnected. Reconnect it with new credentials.": "هذا التكامل مقطوع. أعد ربطه ببيانات اعتماد جديدة.",
  "The stored credentials cannot be decrypted. Reconnect this integration.": "تعذّر فك تشفير بيانات الاعتماد المحفوظة. أعد ربط هذا التكامل.",

  // Ledger rules the forms can reach
  "A transfer needs a destination account": "التحويل يحتاج إلى حساب وجهة",
  "That is an income category": "هذه فئة دخل",
  "That is an expense category": "هذه فئة مصروفات",
  "Required to post": "مطلوب للترحيل",
  "Expected a period as YYYY-MM": "متوقع فترة بصيغة YYYY-MM",
};

/** "<Record> not found": the adjective agrees with the noun, so each record is written out. */
const NOT_FOUND_AR: Readonly<Record<string, string>> = {
  "API key": "مفتاح الـ API غير موجود",
  Account: "الحساب غير موجود",
  Asset: "الأصل غير موجود",
  Attachment: "المرفق غير موجود",
  Budget: "الميزانية غير موجودة",
  Capture: "الالتقاط غير موجود",
  Category: "الفئة غير موجودة",
  Commitment: "الالتزام غير موجود",
  Contribution: "المساهمة غير موجودة",
  Conversation: "المحادثة غير موجودة",
  Counterparty: "الطرف المقابل غير موجود",
  Employee: "الموظف غير موجود",
  File: "الملف غير موجود",
  Goal: "الهدف غير موجود",
  Image: "الصورة غير موجودة",
  Import: "عملية الاستيراد غير موجودة",
  "Inbox item": "البند غير موجود في الصندوق",
  Integration: "التكامل غير موجود",
  Investment: "الاستثمار غير موجود",
  Invitation: "الدعوة غير موجودة",
  Liability: "الالتزام المالي غير موجود",
  "Linked transaction": "المعاملة المرتبطة غير موجودة",
  Member: "العضو غير موجود",
  Membership: "العضوية غير موجودة",
  Memory: "الملاحظة غير موجودة",
  Message: "الرسالة غير موجودة",
  Occurrence: "الدفعة المجدولة غير موجودة",
  "Parent category": "الفئة الرئيسية غير موجودة",
  "Payroll item": "بند الراتب غير موجود",
  "Payroll run": "مسير الرواتب غير موجود",
  Project: "المشروع غير موجود",
  Receivable: "المستحق غير موجود",
  Report: "التقرير غير موجود",
  Rule: "القاعدة غير موجودة",
  Subscription: "الاشتراك غير موجود",
  Suggestion: "الاقتراح غير موجود",
  "Support request": "طلب الدعم غير موجود",
  "Sync run": "عملية المزامنة غير موجودة",
  Transaction: "المعاملة غير موجودة",
  User: "المستخدم غير موجود",
  Valuation: "التقييم غير موجود",
  Webhook: "الـ webhook غير موجود",
  Workspace: "مساحة العمل غير موجودة",
};

/** "A loan cannot be money in": the transaction type as a definite noun, with its verb. */
const TYPE_CANNOT_BE_AR: Readonly<Record<string, string>> = {
  expense: "لا يمكن أن يكون المصروف",
  income: "لا يمكن أن يكون الدخل",
  transfer: "لا يمكن أن يكون التحويل",
  refund: "لا يمكن أن يكون الاسترداد",
  adjustment: "لا يمكن أن تكون التسوية",
  investment: "لا يمكن أن يكون الاستثمار",
  "asset purchase": "لا يمكن أن يكون شراء الأصل",
  "debt payment": "لا يمكن أن يكون سداد الدين",
  loan: "لا يمكن أن يكون القرض",
  equity: "لا يمكن أن تكون حركة حقوق الملكية",
};

/** Interpolated messages: `$1`, `$2` are the captured values, kept as they are. */
export const ERROR_PATTERNS_AR: ReadonlyArray<readonly [RegExp, string]> = [
  [/^Paying with (?:card \(Stripe\)|SSLCommerz) isn't available$/, "طريقة الدفع هذه غير متاحة"],
  [/^No monthly price in (\S+) is set for (.+)$/, "لا يوجد سعر شهري بعملة $1 لباقة $2"],
  [/^No yearly price in (\S+) is set for (.+)$/, "لا يوجد سعر سنوي بعملة $1 لباقة $2"],
  [/^Two credit packs are called "(.+)"$/, 'يوجد حزمتان باسم "$1"'],
  [
    /^Your card subscription couldn't be cancelled \((.+)\)\. Try again, or cancel it in Plan & billing first\.$/s,
    "تعذّر إلغاء الاشتراك المدفوع بالبطاقة ($1). حاول مرة أخرى، أو ألغِه أولًا من «الباقة والدفع».",
  ],
  [/^Could not connect to (.+?): (.+)$/s, "تعذّر الاتصال بـ $1: $2"],
  [/^(.+) does not sync; it receives webhooks$/, "$1 يرسل البيانات بنفسه ولا يحتاج إلى تحديث"],
  [/^This import is (?:\w+); its mapping can no longer change$/, "لا يمكن تغيير ترتيب الأعمدة الآن"],
  [/^Preview the import before committing it \(it is \w+\)$/, "راجع البيانات قبل إضافتها"],
  [/^File storage isn't working: (.+)$/s, "تعذّر حفظ الملفات: $1"],
  [/^Couldn't save the file: (.+)$/s, "تعذّر حفظ الملف: $1"],
  [
    /^([\d,]+) files are stored in this bucket and won't open without these settings\..+$/,
    "يوجد $1 ملف في مكان التخزين هذا، ولن تفتح بدون هذه الإعدادات. انسخها إلى تخزين الخادم أولًا، أو احذف الإعدادات على أي حال.",
  ],
  [/^Invalid credentials: (.+)$/s, "بيانات الدخول غير صحيحة: $1"],
  [/^Invalid config: (.+)$/s, "الإعدادات غير صحيحة: $1"],
  [/^Unsupported file type (.+)$/, "نوع الملف $1 غير مدعوم"],
  [/^Unknown integration provider "(.+)"$/, 'مزوّد التكامل "$1" غير معروف'],
  [/^(.+) is coming soon and cannot be connected yet$/, "$1 قادم قريباً ولا يمكن ربطه الآن"],
  [/^(.+) does not use webhooks$/, "$1 لا يستخدم الـ webhooks"],
  [/^(.+) cannot send test events$/, "$1 لا يمكنه إرسال أحداث تجريبية"],
  [/^"(.+)" \(mapped to (.+)\) is not a column in this file$/, 'العمود "$1" (المطابَق مع $2) غير موجود في هذا الملف'],
  [/^Choose the account (.+) records land in$/, "اختر الحساب الذي تُسجَّل فيه سجلات $1"],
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
    "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو سجّله كمباع أو مستبعد بدلاً من ذلك.",
  ],
  [
    /^(.+) has (\d+) linked transactions?\. Void them too, or close the investment instead\.$/,
    "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو أغلق الاستثمار بدلاً من ذلك.",
  ],
  [
    /^(.+) has (\d+) linked transactions?\. Void them too, or cancel the liability instead\.$/,
    "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو ألغِ الالتزام المالي بدلاً من ذلك.",
  ],
  [
    /^(.+) has (\d+) linked transactions?\. Void them too, or cancel it instead\.$/,
    "عدد المعاملات المرتبطة بـ $1: $2. ألغِها أيضاً، أو ألغِ المستحق بدلاً من ذلك.",
  ],
  [
    /^The principal part \((.+)\) is more than the outstanding (.+)\. Record the difference as interest or pay less\.$/,
    "الجزء المسدد من أصل الدين ($1) أكبر من المتبقي $2. سجّل الفرق كفائدة أو ادفع أقل.",
  ],
  [/^The cost basis released \((.+)\) is more than what is still invested \((.+)\)$/, "أساس التكلفة المحرَّر ($1) أكبر من المبلغ المستثمر المتبقي ($2)"],
  [/^That is more than the (.+) this goal holds$/, "هذا أكبر من المبلغ الموجود في هذا الهدف $1"],
  [/^(.+) has already been received; the amount cannot be less$/, "تم استلام $1 بالفعل، ولا يمكن أن يكون المبلغ أقل من ذلك"],
  [/^(.+) is already sold$/, "$1 مباع بالفعل"],
  [/^(.+) is already disposed$/, "$1 مستبعد بالفعل"],
  [/^This capture is already posted$/, "تم ترحيل هذا الالتقاط بالفعل"],
  [/^This capture is already confirmed$/, "تم تأكيد هذا الالتقاط بالفعل"],
  [/^This capture is already discarded$/, "تم تجاهل هذا الالتقاط بالفعل"],
  [/^This capture is already failed$/, "فشلت قراءة هذا الالتقاط"],
  [/^This invitation was already accepted$/, "قُبلت هذه الدعوة بالفعل"],
  [/^This invitation was already revoked$/, "سُحبت هذه الدعوة بالفعل"],
  [/^This invitation was already expired$/, "انتهت صلاحية هذه الدعوة بالفعل"],
  [
    /^This invitation is for (.+), but you are signed in as (.+)\. Sign in with the invited address to accept it\.$/,
    "هذه الدعوة موجهة إلى $1، لكنك مسجّل الدخول باسم $2. سجّل الدخول بالعنوان المدعو لقبولها.",
  ],
  [/^There is no sheet called "(.+)"\. Sheets: (.+)$/, 'لا توجد ورقة باسم "$1". الأوراق: $2'],
  [/^This file has more than (.+) rows\. Split it and import the parts\.$/, "يحتوي هذا الملف على أكثر من $1 صف. قسّمه واستورد الأجزاء."],
  [/^This pack has no price in (.+)$/, "لا يوجد سعر لهذه الباقة بعملة $1"],
  [/^(.+) is archived$/, "$1 مؤرشف"],
  [/^(.+) is cancelled$/, "$1 ملغى"],
  [/^(.+) is already paid$/, "$1 مدفوع بالفعل"],
  [/^(.+) is closed\. Reopen it to record money moving\.$/, "$1 مغلق. أعد فتحه لتسجيل حركة الأموال."],
  [/^(.+) needs to verify their email address before they can own a workspace$/, "يجب أن يتحقق $1 من بريده الإلكتروني قبل أن يملك مساحة عمل"],
  [/^(.+) is already a member of this workspace$/, "$1 عضو في مساحة العمل هذه بالفعل"],
  [/^(.+) is already paid for (.+)$/, "تم دفع راتب $1 عن $2 بالفعل"],
  [/^(.+) has no salary payment for (.+)$/, "لا توجد دفعة راتب لـ $1 عن $2"],
  [/^There is already a payroll run for (.+)$/, "يوجد مسير رواتب لـ $1 بالفعل"],
  [/^No employees are active in (.+)$/, "لا يوجد موظفون نشطون في $1"],
  [/^That is more than the (.+) still owed$/, "هذا أكبر من المبلغ المتبقي $1"],
  [/^You can only view "(.+)", so this key can't change it$/, 'يمكنك الاطلاع على "$1" فقط، لذلك لا يمكن لهذا المفتاح تغييرها'],
  [/^Rate limit: (\d+) requests a minute per key$/, "حد الطلبات: $1 طلب في الدقيقة لكل مفتاح"],
  [
    /^The assistant can keep (\d+) notes\. Remove some in Settings → AI first\.$/,
    "يمكن للمساعد الاحتفاظ بـ $1 ملاحظة كحد أقصى. أزل بعضها من الإعدادات ← الذكاء الاصطناعي أولاً.",
  ],
  [/^Your (.+) plan includes ([\d,]+) workspaces?\. Upgrade your plan to create more\.$/, "عدد مساحات العمل في خطة $1: $2. رقِّ خطتك لإنشاء المزيد."],
  [
    /^The (.+) plan allows ([\d,]+) (?:person|people) per workspace, open invitations included \(([\d,]+) now\)\. The workspace owner can upgrade to add more\.$/,
    "الحد الأقصى للأشخاص في كل مساحة عمل ضمن خطة $1 هو $2، بما في ذلك الدعوات المفتوحة (العدد الآن $3). يمكن لمالك مساحة العمل ترقية الخطة لإضافة المزيد.",
  ],
  [
    /^This file would go over the (.+) of storage on the (.+) plan \((.+) used\)\. Upgrade the plan or delete files you no longer need\.$/,
    "يتجاوز هذا الملف مساحة التخزين $1 في خطة $2 (المستخدم $3). رقِّ الخطة أو احذف الملفات التي لم تعد بحاجة إليها.",
  ],
  [
    /^API keys and AI agents \(MCP\) aren't included in the (.+) plan\. Upgrade to Pro to use them\.$/,
    "مفاتيح الـ API ووكلاء الذكاء الاصطناعي (MCP) غير مشمولة في خطة $1. رقِّ إلى Pro لاستخدامها.",
  ],
  [
    /^Bank, wallet and app connections aren't included in the (.+) plan\. Upgrade to Pro to connect them\.$/,
    "الاتصالات بالبنوك والمحافظ والتطبيقات غير مشمولة في خطة $1. رقِّ إلى Pro لربطها.",
  ],
  [/^Invalid input: expected (.+), received (.+)$/, "إدخال غير صالح: المتوقع $1، والمستلم $2"],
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
    return `${NOT_FOUND_AR[missing[1] as string]}${message.endsWith("in this workspace") ? " في مساحة العمل هذه" : ""}`;
  }
  const direction = /^An? (.+) cannot be money (in|out)$/.exec(message);
  const type = direction?.[1]?.replaceAll("_", " ");
  if (type && Object.hasOwn(TYPE_CANNOT_BE_AR, type)) return `${TYPE_CANNOT_BE_AR[type]} ${direction?.[2] === "in" ? "مالاً وارداً" : "مالاً صادراً"}`;
  for (const [pattern, replacement] of ERROR_PATTERNS_AR) {
    if (pattern.test(message)) return message.replace(pattern, replacement);
  }
  return message;
}
