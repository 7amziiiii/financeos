"use client";

import type { MoneyFormatOptions } from "@financeos/core";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useMemo } from "react";
import { clientApi } from "@/lib/api/client";
import type { CurrentWorkspace, Me } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";

type AppContextValue = {
  me: Me;
  workspace: CurrentWorkspace;
  isBusiness: boolean;
  canWrite: boolean;
  canManage: boolean;
  locale: string;
  /** For dates and relative times: the interface language, or the number locale in English. */
  dateLocale: string;
  /** Formats minor units in the user's number style; defaults to base currency. */
  money: (minor: number | null | undefined, currency?: string, options?: MoneyFormatOptions) => string;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ me, workspace, children }: { me: Me; workspace: CurrentWorkspace; children: ReactNode }) {
  const { locale: activeLocale, setLocale } = useLocale();
  const router = useRouter();
  // Only a change of the saved preference re-applies it: depending on the active language would undo an unsaved choice.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    const preferredLocale = me.preferences.locale;
    if (preferredLocale && preferredLocale !== activeLocale) {
      setLocale(preferredLocale);
      router.refresh();
    }
  }, [me.preferences.locale, router, setLocale]);
  // A visitor who chose a language before signing in has nothing saved yet. Save it, so emails,
  // notifications and other devices follow. English is the default and needs no record.
  // Only the language they arrived with: one tried out later in Settings is saved by its Save button.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (!me.preferences.locale && activeLocale !== "en")
      void clientApi("/me/preferences", { method: "PATCH", body: { locale: activeLocale } }).catch(() => undefined);
  }, [me.preferences.locale]);
  const value = useMemo<AppContextValue>(() => {
    const locale = me.preferences.numberLocale ?? "en-IN";
    return {
      me,
      workspace,
      isBusiness: workspace.kind === "business",
      canWrite: workspace.role !== "viewer",
      canManage: workspace.role === "owner" || workspace.role === "admin",
      locale,
      dateLocale: activeLocale === "ar-PS" ? activeLocale : locale,
      money: (minor, currency, options) =>
        minor === null || minor === undefined ? "—" : formatMoney(minor, currency ?? workspace.baseCurrency, { locale, ...options }),
    };
  }, [me, workspace, activeLocale]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside <AppProvider>");
  return value;
}
