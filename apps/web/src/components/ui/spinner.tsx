"use client";

import { Loader2Icon } from "lucide-react";
import type React from "react";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/locale-context";

export function Spinner({ className, ...props }: React.ComponentProps<typeof Loader2Icon>): React.ReactElement {
  const { t } = useLocale();
  return <Loader2Icon aria-label={t("shell.loading")} className={cn("animate-spin", className)} role="status" {...props} />;
}
