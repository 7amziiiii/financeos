export const settingsMessages = {
  settings: {
    pages: {
      account: { title: "Data & account", description: "Take a copy of your records, or delete your account." },
      ai: { title: "AI", description: "AI suggests; the ledger decides. Control what it may do on its own." },
      audit: { title: "Audit log", description: "Who changed what, when, and from where." },
      categories: { title: "Categories", description: "Subcategories roll up into their parent in every report and budget." },
      currency: { title: "Currency", description: "Exchange rates used to convert foreign amounts into your reporting currency." },
      notifications: { title: "Notifications", description: "When and how FinanceOS reminds you." },
      preferences: { title: "Preferences", description: "Theme, number format and calendar." },
      profile: { title: "Profile", description: "How you sign in and appear to others." },
      rules: { title: "Rules", description: "Categorise, route and flag transactions automatically — before any AI is involved." },
      security: { title: "Security", description: "Devices and sessions." },
      workspace: {
        title: "Workspace & members",
        description: "Personal and business books stay separate: each workspace has its own accounts, categories, reports and people.",
      },
    },
  },
} as const;
