import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { getDirection, translate } from "@/lib/i18n";
import { LocaleProvider } from "@/lib/locale-context";
import { getRequestLocale } from "@/lib/locale-server";
import { ThemeScript } from "./theme-script";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return {
    title: { default: "FinanceOS", template: "%s · FinanceOS" },
    description: translate(locale, "common.siteDescription"),
    applicationName: "FinanceOS",
    icons: { icon: "/icon.svg" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getRequestLocale();
  return (
    <html lang={locale} dir={getDirection(locale)} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <LocaleProvider initialLocale={locale}>
          <ToastProvider position="bottom-right">{children}</ToastProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
