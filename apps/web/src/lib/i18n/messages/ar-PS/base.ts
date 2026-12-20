const base = {
  common: {
    breadcrumb: { label: "مسار التنقل", more: "المزيد" },
    sidebar: { title: "التنقل", mobileDescription: "تنقل بين الأقسام" },
    a11y: { toggleSidebar: "تبديل الشريط الجانبي" },
    language: { label: "اللغة", english: "English", arabic: "العربية", current: "العربية" },
    actions: { save: "حفظ", cancel: "إلغاء" , close: "إغلاق", remove: "إزالة"},
  },
  preferences: {
    language: {
      label: "اللغة",
      description: "اختر اللغة المستخدمة في FinanceOS.",
      saved: "تم حفظ تفضيل اللغة",
    },
  },
} as const;

export { base };
