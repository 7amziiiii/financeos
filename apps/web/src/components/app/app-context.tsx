"use client";

import type { MoneyFormatOptions } from "@financeos/core";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { clientApi } from "@/lib/api/client";
import type { CurrentWorkspace, Me } from "@/lib/api/types";
import { claimWorkspaceCookie, showWorkspace } from "@/lib/api/workspace";
import { authClient } from "@/lib/auth-client";
import { formatMoney } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";
import { invalidateApiCache } from "@/lib/use-api";

const RENEW_SESSION_MS = 60 * 60 * 1000;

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

/** Keeps this tab on the workspace it shows while other tabs open different ones. */
function useShownWorkspace(id: string) {
  // While rendering, before the forms inside: they read the cached lists as they open, sooner than
  // the clean-up of the previous workspace runs. The app shell mounts anew for each workspace.
  useState(() => invalidateApiCache());
  // A layout effect: children fetch in their own effects, which run after it.
  useLayoutEffect(() => {
    const hide = showWorkspace(id);
    return () => {
      hide();
      // The cached lists are this workspace's.
      invalidateApiCache();
    };
  }, [id]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: claims again when the workspace on screen changes
  useEffect(() => {
    claimWorkspaceCookie();
    window.addEventListener("focus", claimWorkspaceCookie);
    document.addEventListener("visibilitychange", claimWorkspaceCookie);
    return () => {
      window.removeEventListener("focus", claimWorkspaceCookie);
      document.removeEventListener("visibilitychange", claimWorkspaceCookie);
    };
  }, [id]);
}

/**
 * Extends the session of someone who uses the app. Only a call from the
 * browser can: the renewed cookie has to come back to it, and pages are
 * rendered on the server.
 */
function useSessionRenewal() {
  useEffect(() => {
    let last = 0;
    const renew = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < RENEW_SESSION_MS) return;
      last = Date.now();
      void authClient.getSession({ query: { disableCookieCache: true } }).catch(() => undefined);
    };
    renew();
    window.addEventListener("focus", renew);
    document.addEventListener("visibilitychange", renew);
    return () => {
      window.removeEventListener("focus", renew);
      document.removeEventListener("visibilitychange", renew);
    };
  }, []);
}

export function AppProvider({ me, workspace, children }: { me: Me; workspace: CurrentWorkspace; children: ReactNode }) {
  useShownWorkspace(workspace.id);
  useSessionRenewal();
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
