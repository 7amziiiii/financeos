"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/locale-context";

export default function InviteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useLocale();
  return (
    <div className="space-y-4">
      <span className="flex size-10 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
        <TriangleAlert className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">{t("public.auth.inviteError")}</h1>
        <p className="text-sm text-muted-foreground">{t("public.auth.inviteErrorBody")}</p>
      </div>
      <Button className="w-full" onClick={reset}>
        <RotateCcw className="size-3.5" /> {t("public.auth.tryAgain")}
      </Button>
      {error.digest && (
        <p dir="auto" className="text-center text-[11px] text-muted-foreground">
          {t("public.auth.reference", { reference: error.digest })}
        </p>
      )}
    </div>
  );
}
