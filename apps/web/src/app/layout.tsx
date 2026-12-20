import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { LocaleProvider } from "@/lib/locale-context";
import { getDirection } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";
import { ToastProvider } from "@/components/ui/toast";
import { ThemeScript } from "./theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FinanceOS", template: "%s · FinanceOS" },
  description: "Your personal and business finances in one place: capture, connect, understand, act.",
  applicationName: "FinanceOS",
  icons: { icon: "/icon.svg" },
};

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
