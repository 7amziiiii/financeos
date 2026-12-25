"use client";

import { latinDigitsLocale } from "@financeos/core";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { PLAN_LIMIT_EVENT, type PlanLimitEventDetail } from "@/lib/api/types/billing";
import { formatBytes } from "@/lib/format";
import { isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { intlLocale } from "./labels";

/** Keyed by the limit that was reached; anything else gets the generic title. */
const TITLE_KEYS: Record<string, "workspaces" | "membersPerWorkspace" | "storageBytes" | "apiAccess" | "integrations" | "aiCredits"> = {
  workspaces: "workspaces",
  membersPerWorkspace: "membersPerWorkspace",
  storageBytes: "storageBytes",
  apiAccess: "apiAccess",
  integrations: "integrations",
  aiCredits: "aiCredits",
};

/**
 * One dialog for the whole app: any request refused with HTTP 402
 * `plan_limit` (a workspace, an invitation, an upload, an API key…) says
 * which limit was reached and offers the plans.
 */
export function PlanLimitDialog() {
  const { t, locale } = useLocale();
  const numbers = intlLocale(locale);
  const [detail, setDetail] = useState<PlanLimitEventDetail | null>(null);

  useEffect(() => {
    const onLimit = (event: Event) => setDetail((event as CustomEvent<PlanLimitEventDetail>).detail);
    window.addEventListener(PLAN_LIMIT_EVENT, onLimit);
    return () => window.removeEventListener(PLAN_LIMIT_EVENT, onLimit);
  }, []);

  const usage = (d: PlanLimitEventDetail) => {
    const info = d.details;
    if (!info || info.used === undefined || info.allowed === undefined || info.allowed === null) return null;
    const format = info.limit === "storageBytes" ? formatBytes : (n: number) => n.toLocaleString(latinDigitsLocale(numbers));
    return t("billingUi.limit.usage", { used: isolateText(format(info.used)), allowed: isolateText(format(info.allowed)) });
  };

  const used = detail ? usage(detail) : null;
  const titleKey = TITLE_KEYS[detail?.details?.limit ?? ""];
  return (
    <Dialog open={detail !== null} onOpenChange={(open) => !open && setDetail(null)}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <div className="mb-1 flex size-9 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Sparkles className="size-4" aria-hidden />
          </div>
          <DialogTitle>
            {titleKey === "workspaces"
              ? t("billingUi.limit.workspaces")
              : titleKey === "membersPerWorkspace"
                ? t("billingUi.limit.membersPerWorkspace")
                : titleKey === "storageBytes"
                  ? t("billingUi.limit.storageBytes")
                  : titleKey === "apiAccess"
                    ? t("billingUi.limit.apiAccess")
                    : titleKey === "integrations"
                      ? t("billingUi.limit.integrations")
                      : titleKey === "aiCredits"
                        ? t("billingUi.limit.aiCredits")
                        : t("billingUi.limit.fallback")}
          </DialogTitle>
          <DialogDescription>{detail?.message}</DialogDescription>
        </DialogHeader>
        {used && (
          <DialogPanel>
            <p className="text-sm text-muted-foreground tabular-nums">{used}</p>
          </DialogPanel>
        )}
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => setDetail(null)}>
            {t("billingUi.limit.notNow")}
          </Button>
          <Button size="sm" render={<Link href="/settings/billing" />} onClick={() => setDetail(null)}>
            {t("billingUi.limit.seePlans")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
