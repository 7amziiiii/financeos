"use client";

import { Activity, Bot, Building2, CreditCard, HardDrive, History, LayoutDashboard, LifeBuoy, type LucideIcon, Plug, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PageShell } from "@/components/app/page-shell";
import { cn } from "@/lib/cn";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";

const NAV: Array<{ href: string; label: MessageKey; icon: LucideIcon }> = [
  { href: "/admin", label: "admin.nav.overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "admin.nav.users", icon: Users },
  { href: "/admin/workspaces", label: "admin.nav.workspaces", icon: Building2 },
  { href: "/admin/jobs", label: "admin.nav.jobs", icon: Activity },
  { href: "/admin/ai", label: "admin.nav.ai", icon: Bot },
  { href: "/admin/storage", label: "admin.nav.storage", icon: HardDrive },
  { href: "/admin/billing", label: "admin.nav.billing", icon: CreditCard },
  { href: "/admin/support", label: "admin.nav.support", icon: LifeBuoy },
  { href: "/admin/integrations", label: "admin.nav.integrations", icon: Plug },
  { href: "/admin/audit", label: "admin.nav.audit", icon: History },
];

/** Platform admin frame: the app shell with an admin tab strip. */
export function AdminPage({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useLocale();
  const adminLabel = t("shell.nav.admin");
  return (
    <PageShell title={title} crumbs={[{ label: adminLabel, href: "/admin" }]} width="wide">
      <nav aria-label={adminLabel} className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 pb-2 md:mx-0 md:px-0">
        {NAV.map((item) => {
          const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-sm transition-colors",
                active ? "bg-accent font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <item.icon className="size-3.5" />
              {t(item.label)}
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{title}</h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </PageShell>
  );
}

/** A plain admin table in the TeamOS table style. */
export function AdminTable({
  headers,
  children,
  empty,
}: {
  headers: Array<string | { label: string; align?: "right" }>;
  children: ReactNode;
  empty?: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-left [&>th]:font-medium">
            {headers.map((header) => {
              const h = typeof header === "string" ? { label: header } : header;
              return (
                <th key={h.label} className={cn(h.align === "right" && "text-right!")}>
                  {h.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border [&>tr>td]:px-3 [&>tr>td]:py-2">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
