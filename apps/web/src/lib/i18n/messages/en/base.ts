const base = {
  common: {
    language: { label: "Language", english: "English", arabic: "العربية", current: "English" },
    greeting: "Hello, {name}",
    siteDescription: "Your personal and business finances in one place: capture, connect, understand, act.",
    actions: { save: "Save", cancel: "Cancel", close: "Close", remove: "Remove" },
    breadcrumb: { label: "Breadcrumb", more: "More" },
    sidebar: { title: "Navigation", mobileDescription: "Move between sections" },
    a11y: { toggleSidebar: "Toggle sidebar" },
  },
  preferences: {
    language: {
      label: "Language",
      description: "Choose the language used across FinanceOS.",
      saved: "Language preference saved",
    },
  },
} as const;

export { base };
