"use client";

import { useRouter } from "next/navigation";
import type { LOCALES } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();
  const router = useRouter();
  return (
    <label className={`inline-flex items-center gap-2 text-sm ${className ?? ""}`}>
      <span>{t("common.language.label")}</span>
      <select
        aria-label={t("common.language.label")}
        className="h-9 rounded-md border border-border bg-background px-2"
        value={locale}
        onChange={(event) => {
          setLocale(event.target.value as (typeof LOCALES)[number]);
          router.refresh();
        }}
      >
        <option value="en">{t("common.language.english")}</option>
        <option value="ar-PS">{t("common.language.arabic")}</option>
      </select>
    </label>
  );
}
