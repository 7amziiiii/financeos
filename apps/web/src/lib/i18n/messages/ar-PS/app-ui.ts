// Application UI copy (teams, settings, auth, integrations, capture, and shared components).
export const appUi = {
  accountForm: {
    institutionPlaceholder: "بنك المدينة"
  },
  blocks: {
    confidence: "نسبة الثقة {percent}٪",
    status: {
      posted: "منشور",
      draft: "مسودة",
      pending: "قيد الانتظار",
      void: "ملغى",
      active: "نشط",
      paid: "مدفوع",
      overdue: "متأخر",
      partiallyPaid: "مدفوع جزئياً",
      cancelled: "ملغي",
      failed: "فشل",
      succeeded: "ناجح",
      partial: "جزئي",
      running: "قيد التشغيل",
      connected: "متصل",
      error: "خطأ",
      needsAttention: "بحاجة إلى انتباه",
      disconnected: "غير متصل",
      syncing: "جارٍ المزامنة",
      trial: "تجريبي",
      renewalDue: "موعد التجديد",
      expired: "منتهي",
      paused: "متوقف مؤقتاً",
      scheduled: "مجدول"
    }
  },
  errors: {
    page: {
      title: "تعذّر تحميل هذه الصفحة",
      body: "حدث خطأ أثناء قراءة بياناتك.",
      recordsSafe: "سجلاتك في أمان.",
      retry: "حاول مرة أخرى",
      reference: "المرجع {reference}"
    },
    notFound: {
      title: "لا يوجد شيء هنا",
      body: "هذه الصفحة غير موجودة، أو أن السجل يتبع مساحة عمل أخرى.",
      back: "العودة إلى النظرة العامة"
    },
    global: {
      title: "حدث خطأ ما · FinanceOS",
      heading: "تعذّر تحميل FinanceOS",
      body: "حدث خطأ من جهتنا. سجلاتك في أمان، وقد تم الإبلاغ عن الخطأ.",
      retry: "حاول مرة أخرى"
    }
  },
  settingsNav: {
    label: "الإعدادات",
    groups: {
      account: "الحساب",
      workspace: "مساحة العمل",
      aiIntegrations: "الذكاء الاصطناعي والتكاملات"
    }
  },
  teams: {
    roles: {
      owner: "المالك",
      admin: "مدير",
      member: "عضو",
      viewer: "مشاهد"
    },
    roleDescriptions: {
      owner: "يملك مساحة العمل: الفوترة وحذفها ونقل ملكيتها.",
      admin: "يدير الإعدادات والأشخاص وجميع السجلات.",
      member: "يضيف السجلات ويعدّلها.",
      viewer: "يرى كل شيء دون أن يغيّر شيئاً."
    },
    expires: {
      today: "اليوم",
      tomorrow: "غداً",
      inDays: "خلال {count} يوم"
    },
    toast: {
      upgradeDescription: "قم بترقية خطتك لإضافة المزيد.",
      seePlans: "عرض الخطط",
      generic: "حدث خطأ ما. حاول مرة أخرى.",
      copyFailed: "تعذّر النسخ: حدّد الرابط وانسخه يدوياً",
      linkCopied: "تم نسخ الرابط"
    },
    planLimit: {
      title: "خطتك ممتلئة",
      seePlans: "عرض الخطط والترقية"
    },
    members: {
      title: "الأعضاء",
      description: "يدير المديرون الإعدادات والأشخاص، ويضيف الأعضاء السجلات ويعدّلونها، ويمكن للمشاهدين الاطلاع دون التغيير.",
      inviteLabel: "دعوة بالبريد الإلكتروني",
      roleAria: "الدور",
      sendInvite: "إرسال الدعوة",
      sentToast: "تم إرسال الدعوة إلى {email}",
      readyToast: "الدعوة جاهزة لـ {email}",
      roleHint: "{role}: {description} صالح الرابط لمرة واحدة، لمدة {days} أيام، ولمن سجّل الدخول بهذا العنوان بعد التحقق منه فقط.",
      adminNote: " يمكن للمالك وحده إضافة المديرين.",
      pendingTitle: "الدعوات المعلّقة",
      pendingEmpty: "لا يوجد أحد في انتظار الانضمام إلى {workspace}. ادعُ محاسباً أو شريكاً أو أحد أفراد العائلة من الأعلى؛ تظهر دعوته هنا حتى يقبلها.",
      issuedEmailedTitle: "أرسلنا دعوة بالبريد الإلكتروني إلى {email}",
      issuedReadyTitle: "الدعوة لـ {email} جاهزة",
      issuedEmailedBody: "يمكنك أيضاً إرسال هذا الرابط إليه بنفسك. يعمل مرة واحدة، ولصاحبه فقط.",
      issuedManualBody: "البريد الإلكتروني غير مُعدّ هنا، لذا انسخ الرابط وأرسله إليه بنفسك. يعمل مرة واحدة، ولصاحبه فقط.",
      linkLabel: "رابط الدعوة",
      copy: "نسخ",
      dismiss: "إغلاق",
      you: " (أنت)",
      joined: " · انضم {time}",
      notVerified: " · البريد غير متحقق منه",
      roleOf: "دور {name}",
      removeAria: "إزالة {name}",
      removeTitle: "إزالة من مساحة العمل",
      roleChanged: "تم تغيير الدور: أصبح دور {name} {role}.",
      removeDialogTitle: "إزالة {name}؟",
      removeDialogBody: "يفقد الوصول إلى {workspace} فوراً. تبقى السجلات التي أضافها في الدفاتر. يمكنك دعوته مجدداً لاحقاً.",
      cancel: "إلغاء",
      remove: "إزالة",
      removedToast: "تمت إزالة {name} من {workspace}",
      expiredNote: "منتهية الصلاحية · أعد الإرسال لمنحه رابطاً جديداً",
      expiresOn: "تنتهي {when}",
      invitedBy: " · دعاه {name}",
      expiredBadge: "منتهية",
      actionsFor: "إجراءات لـ {email}",
      resendEmail: "إعادة إرسال البريد",
      copyNewLink: "نسخ رابط جديد",
      withdraw: "سحب الدعوة",
      withdrawnToast: "تم سحب الدعوة لـ {email}",
      resentToast: "تم إرسال دعوة جديدة إلى {email}",
      newLinkManual: "الرابط الجديد جاهز: البريد الإلكتروني غير مُعدّ، فانسخه من الأسفل",
      newLinkCopied: "تم نسخ الرابط الجديد. لم يعد الرابط السابق يعمل."
    },
    danger: {
      title: "منطقة الخطر",
      ownerHint: "سلّم مساحة العمل إلى شخص آخر، أو احذفها نهائياً.",
      memberHint: "توقف عن الانتماء إلى مساحة العمل هذه.",
      transferTitle: "نقل الملكية",
      transferBody: "اجعل عضواً آخر مالكاً. تغطي خطته مساحة العمل من ذلك الحين، وتبقى مديراً.",
      transfer: "نقل",
      deleteTitle: "حذف مساحة العمل",
      deleteOnlyOne: "هذه مساحة العمل الوحيدة لديك، لذا لا يمكن حذفها. أنشئ أخرى أولاً، أو احذف حسابك بدلاً من ذلك.",
      deleteBody: "يحذف {workspace} مع كل حساب ومعاملة وملف وتقرير فيها، لجميع الأعضاء. لا يمكن التراجع عن ذلك.",
      delete: "حذف",
      leaveTitle: "مغادرة مساحة العمل",
      leaveOnlyOne: "هذه مساحة العمل الوحيدة لديك، لذا لا يمكنك مغادرتها. أنشئ أخرى أولاً.",
      leaveBody: "تفقد الوصول إلى {workspace}. تبقى السجلات التي أضفتها. يمكن للمالك أو المدير دعوتك من جديد.",
      leave: "مغادرة",
      leaveDialogTitle: "مغادرة {workspace}؟",
      leaveDialogBody: "تفقد الوصول فوراً. للعودة، يجب أن يدعوك مالك أو مدير من جديد.",
      leaveConfirm: "مغادرة مساحة العمل",
      leftToast: "غادرت {workspace}",
      transferDialogBody: "يمكن للمالك الجديد إدارة الخطة والأعضاء وحذف مساحة العمل. تبقى مديراً؛ ولا يمكنه إعادتها إلا هو.",
      newOwner: "المالك الجديد",
      chooseMember: "اختر عضواً",
      noEligible: "لا يوجد هنا من يمكنه امتلاك مساحة العمل بعد: يجب أن يكون المالك الجديد قد تحقق من بريده الإلكتروني.",
      noOthers: "أنت العضو الوحيد. ادعُ الشخص الذي يجب أن يملكها أولاً؛ وبعد انضمامه يمكنك نقل الملكية إليه.",
      unverifiedOne: "لم يُدرج عضو واحد لأنه لم يتحقق من بريده الإلكتروني بعد.",
      unverifiedMany: "لم يُدرج {count} من الأعضاء لأنهم لم يتحققوا من بريدهم الإلكتروني بعد.",
      transferredToast: "أصبح {name} يملك {workspace} الآن. أنت مدير.",
      transferLimit: "خطة {name} لا تتسع لمساحة عمل أخرى. {message}",
      transferConfirm: "نقل الملكية",
      cancel: "إلغاء",
      deleteDialogTitle: "حذف {workspace}؟",
      deleteDialogBody: "تُحذف كل الحسابات والمعاملات والمرفقات والميزانيات والتقارير في مساحة العمل هذه لجميع أعضائها. لا يمكن التراجع عن ذلك. صدّر أي شيء تريد الاحتفاظ به أولاً.",
      typePrefix: "اكتب",
      typeSuffix: "للتأكيد",
      deletedToast: "تم حذف {workspace}",
      deleteConfirm: "حذف مساحة العمل"
    },
    invite: {
      withdrawnTitle: "تم سحب هذه الدعوة",
      withdrawnBody: "قام {inviter} بسحب الدعوة إلى {workspace}، أو أرسل دعوة أحدث. اطلب رابطاً جديداً إن كنت لا تزال بحاجة إلى الوصول.",
      joinedTitle: "أنت ضمن {workspace}",
      acceptedBody: "تم قبول هذه الدعوة.",
      usedTitle: "تم استخدام هذه الدعوة من قبل",
      usedBody: "كل رابط يعمل مرة واحدة. اطلب من {inviter} رابطاً جديداً إن كنت لا تزال بحاجة إلى الوصول إلى {workspace}.",
      expiredTitle: "انتهت صلاحية هذه الدعوة",
      expiredBody: "تبقى روابط الدعوة صالحة لمدة 7 أيام. اطلب من {inviter} إرسال رابط جديد لك إلى {workspace}.",
      alreadyMember: "أنت عضو بالفعل في {workspace}.",
      openWorkspace: "فتح مساحة العمل",
      headline: "دعاك {inviter} للانضمام إلى {workspace}",
      subline: "مساحة عمل {kind} على FinanceOS. أُرسلت إلى {email}، وتنتهي {when}.",
      kindBusiness: "أعمال",
      kindPersonal: "شخصية",
      signedOutBody: "سجّل الدخول، أو أنشئ حساباً، باستخدام {email} لقبول الدعوة. ارجع إلى هذا الرابط لاحقاً إذا لم يُفتح تلقائياً.",
      signInAccept: "سجّل الدخول لقبول الدعوة",
      createAccount: "إنشاء حساب",
      differentEmailTitle: "هذه الدعوة لبريد إلكتروني مختلف",
      differentEmailBody: "أُرسلت إلى {email}، لكنك مسجّل الدخول باسم {signedInAs}. يمكن للعنوان المدعو وحده قبولها.",
      signInInvited: "سجّل الدخول بالبريد المدعو",
      sameAccountHint: "هل يجب أن يكون هذا الحساب؟ اطلب من {inviter} دعوة {signedInAs} بدلاً من ذلك.",
      verifyTitle: "تحقّق من بريدك الإلكتروني أولاً",
      verifyBody: "لحماية الدعوات، لا يمكن قبولها إلا من عنوان متحقق منه. أكّد {email} عبر الرابط الذي أرسلناه إليك، ثم افتح هذه الدعوة مجدداً.",
      verifyMine: "التحقق من بريدي",
      acceptAndOpen: "قبول وفتح {workspace}",
      welcomeToast: "مرحباً بك في {workspace}",
      fullTitle: "مساحة العمل ممتلئة",
      acceptFailedTitle: "تعذّر قبول الدعوة",
      planFullHint: "اطلب من {inviter} ترقية خطته أو تحرير مقعد، ثم حاول مرة أخرى.",
      verifyEmailLink: "التحقق من بريدك الإلكتروني",
      rateLimitedTitle: "محاولات كثيرة جداً",
      rateLimitedBody: "انتظر دقيقة، ثم افتح رابط الدعوة مجدداً.",
      invalidTitle: "رابط الدعوة هذا لا يعمل",
      invalidBody: "قد يكون غير مكتمل، أو ربما استبدلته دعوة أحدث. افتح آخر بريد دعوة، أو اطلب من الشخص الذي دعاك إرسالها من جديد.",
      goToApp: "الانتقال إلى FinanceOS",
      signIn: "تسجيل الدخول",
      genericError: "حدث خطأ ما. حاول مرة أخرى."
    }
  },
  welcome: {
    previewLine: "৳15,000.00 · إيجار المكتب · من bKash · اليوم"
  },
  workspaceSettings: {
    namePlaceholder: "شركة الأفق"
  }
} as const;
