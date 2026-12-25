"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/client-errors";
import { getDirection, getLocale, LOCALE_COOKIE, translate } from "@/lib/i18n";

// The root layout is gone here, so the locale comes from the cookie the app sets.
function readLocale() {
  if (typeof document === "undefined") return getLocale(undefined);
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
  return getLocale(match?.[1]);
}

// Replaces the root layout when it fails, so it brings its own document and
// styles: globals.css and the theme script are not loaded here.
const styles = `
  :root { color-scheme: light dark; }
  body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; background: #fafafa; color: #0a0a0a; }
  main { max-width: 28rem; margin: 0 auto; padding: 5rem 1rem; display: flex; flex-direction: column; align-items: center; gap: 0.75rem; text-align: center; }
  h1 { font-size: 1.125rem; font-weight: 600; margin: 0; }
  p { font-size: 0.875rem; color: #525252; margin: 0; }
  button { margin-top: 0.25rem; font: inherit; font-size: 0.875rem; padding: 0.4rem 0.9rem; border-radius: 0.5rem; border: 1px solid #0a0a0a; background: #0a0a0a; color: #fafafa; cursor: pointer; }
  small { font-size: 11px; color: #737373; }
  @media (prefers-color-scheme: dark) {
    body { background: #0a0a0a; color: #fafafa; }
    p { color: #a3a3a3; }
    button { background: #fafafa; color: #0a0a0a; border-color: #fafafa; }
  }
`;

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportClientError(error, "global");
  }, [error]);
  const locale = readLocale();
  const t = (key: "appUi.errors.global.title" | "appUi.errors.global.heading" | "appUi.errors.global.body" | "appUi.errors.global.retry") =>
    translate(locale, key);

  return (
    <html lang={locale} dir={getDirection(locale)}>
      <body>
        <title>{t("appUi.errors.global.title")}</title>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static styles for the fallback document */}
        <style dangerouslySetInnerHTML={{ __html: styles }} />
        <main>
          <h1>{t("appUi.errors.global.heading")}</h1>
          <p>{t("appUi.errors.global.body")}</p>
          <button type="button" onClick={retry}>
            {t("appUi.errors.global.retry")}
          </button>
          {error.digest && <small>{translate(locale, "appUi.errors.page.reference", { reference: error.digest })}</small>}
        </main>
      </body>
    </html>
  );
}
