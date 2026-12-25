"use client";

import {
  Bell,
  Bot,
  Building2,
  Coins,
  CreditCard,
  Database,
  History,
  type LucideIcon,
  Plug,
  Shield,
  SlidersHorizontal,
  Tags,
  User,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";

const SECTIONS: Array<{
  titleKey: MessageKey;
  items: Array<{ href: string; labelKey: MessageKey; icon: LucideIcon; match?: string }>;
}> = [
  {
    titleKey: "appUi.settingsNav.groups.account",
    items: [
      { href: "/settings/profile", labelKey: "settings.pages.profile.title", icon: User },
      { href: "/settings/preferences", labelKey: "settings.pages.preferences.title", icon: SlidersHorizontal },
      { href: "/settings/notifications", labelKey: "settings.pages.notifications.title", icon: Bell },
      { href: "/settings/security", labelKey: "settings.pages.security.title", icon: Shield },
      { href: "/settings/billing", labelKey: "settingsDetail.planBilling", icon: CreditCard },
      { href: "/settings/account", labelKey: "settings.pages.account.title", icon: Database },
    ],
  },
  {
    titleKey: "appUi.settingsNav.groups.workspace",
    items: [
      { href: "/settings/workspace", labelKey: "settings.pages.workspace.title", icon: Building2 },
      { href: "/settings/categories", labelKey: "settings.pages.categories.title", icon: Tags },
      { href: "/settings/rules", labelKey: "settings.pages.rules.title", icon: Workflow },
      { href: "/settings/currency", labelKey: "settings.pages.currency.title", icon: Coins },
      { href: "/settings/audit", labelKey: "settings.pages.audit.title", icon: History },
    ],
  },
  {
    titleKey: "appUi.settingsNav.groups.aiIntegrations",
    items: [
      { href: "/settings/ai", labelKey: "settings.pages.ai.title", icon: Bot },
      // Connected apps, imports, sync history and API keys: every /integrations screen.
      { href: "/integrations", labelKey: "shell.nav.integrations", icon: Plug, match: "/integrations" },
    ],
  },
];

/** The settings sidebar: a column on desktop, a scrolling strip on a phone. */
export function SettingsNav() {
  const { t } = useLocale();
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("appUi.settingsNav.label")}
      className="-mx-4 -mt-4 mb-4 shrink-0 border-border border-b md:mx-0 md:mt-0 md:mb-0 md:w-56 md:border-e md:border-b-0"
    >
      <div className="no-scrollbar flex gap-1 overflow-x-auto p-2 md:sticky md:top-0 md:flex-col md:gap-4 md:p-4">
        {SECTIONS.map((section) => (
          <div key={section.titleKey} className="flex gap-1 md:flex-col">
            <p className="hidden px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground md:block">{t(section.titleKey)}</p>
            {section.items.map((item) => {
              const active = pathname === item.href || (item.match !== undefined && pathname.startsWith(item.match));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm transition-colors",
                    active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <item.icon className="size-4" />
                  {t(item.labelKey)}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}
