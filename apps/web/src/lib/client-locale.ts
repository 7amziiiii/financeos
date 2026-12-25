import { getLocale } from "./i18n";

/** The page's language, for helpers outside React (the root layout puts it on <html>). */
export const clientLocale = () => getLocale(typeof document === "undefined" ? undefined : document.documentElement.lang);
