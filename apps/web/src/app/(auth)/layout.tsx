import { Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/app/language-switcher";
import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const locale = await getRequestLocale();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-sidebar px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Wallet className="size-5" />
        </span>
        <span className="text-lg font-semibold tracking-tight">FinanceOS</span>
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-xs/5">{children}</div>
      <p className="mt-6 max-w-sm text-center text-xs text-muted-foreground">
        {translate(locale, "public.site.footer")}
      </p>
    </div>
  );
}
