"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from "react";
import { getDirection, getLocale, LOCALE_COOKIE, type Locale, type MessageKey, translate } from "./i18n";

type LocaleContextValue = { locale: Locale; setLocale: (locale: Locale) => void; t: (key: MessageKey, vars?: Record<string, string | number>) => string };
const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setValue] = useState(initialLocale);
  const setLocale = useCallback((next: Locale) => {
    const safeLocale = getLocale(next);
    setValue(safeLocale);
    document.documentElement.lang = safeLocale;
    document.documentElement.dir = getDirection(safeLocale);
    document.cookie = `${LOCALE_COOKIE}=${safeLocale}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }, []);
  const value = useMemo(
    () => ({ locale, setLocale, t: (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars) }),
    [locale, setLocale],
  );
  return (
    <LocaleContext.Provider value={value}>
      {/* Menus, tabs and pickers take their arrow keys and submenu side from this, not from <html dir>. */}
      <DirectionProvider direction={getDirection(locale)}>{children}</DirectionProvider>
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale must be used inside <LocaleProvider>");
  return value;
}
