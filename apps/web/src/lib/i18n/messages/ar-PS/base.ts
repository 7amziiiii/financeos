const base = {
  common: {
    breadcrumb: { label: "مكانك في التطبيق", more: "المزيد" },
    sidebar: { title: "القائمة", mobileDescription: "انتقل بين أقسام التطبيق" },
    a11y: { toggleSidebar: "إظهار القائمة الجانبية أو إخفاؤها" },
    language: { label: "اللغة", english: "English", arabic: "العربية", current: "العربية" },
    greeting: "مرحبًا، {name}",
    siteDescription: "أموالك الشخصية وأموال عملك في مكان واحد: سجّلها، وافهم أين تذهب، وقرّر ما تفعله.",
    actions: { save: "حفظ", cancel: "إلغاء", close: "إغلاق", remove: "إزالة" },
  },
  preferences: {
    language: {
      label: "اللغة",
      description: "اختر اللغة المستخدمة في FinanceOS.",
      saved: "تم حفظ اللغة",
    },
  },
} as const;

export { base };
