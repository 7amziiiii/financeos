"use client";

import { ShieldAlert } from "lucide-react";
import { AdminTable } from "@/components/admin/admin-page";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import { formatNumber, type MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";

export type PlatformAuditRow = {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  details: Record<string, unknown>;
  ip: string | null;
  createdAt: string;
};

const LABELS: Record<string, MessageKey> = {
  "user.banned": "adminUi.platformAudit.actions.userBanned",
  "user.unbanned": "adminUi.platformAudit.actions.userUnbanned",
  "user.role_changed": "adminUi.platformAudit.actions.userRoleChanged",
  "user.impersonated": "adminUi.platformAudit.actions.userImpersonated",
  "user.impersonation_stopped": "adminUi.platformAudit.actions.userImpersonationStopped",
  "user.sessions_revoked": "adminUi.platformAudit.actions.userSessionsRevoked",
  "user.session_revoked": "adminUi.platformAudit.actions.userSessionRevoked",
  "user.removed": "adminUi.platformAudit.actions.userRemoved",
  "user.password_set": "adminUi.platformAudit.actions.userPasswordSet",
  "user.updated": "adminUi.platformAudit.actions.userUpdated",
  "user.created": "adminUi.platformAudit.actions.userCreated",
  "user.deleted_by_admin": "adminUi.platformAudit.actions.userDeletedByAdmin",
  "account.deleted": "adminUi.platformAudit.actions.accountDeleted",
  "workspace.deleted": "adminUi.platformAudit.actions.workspaceDeleted",
  "billing.config_updated": "adminUi.platformAudit.actions.billingConfigUpdated",
  "billing.plan_set": "adminUi.platformAudit.actions.billingPlanSet",
  "billing.credits_added": "adminUi.platformAudit.actions.billingCreditsAdded",
  "support.open": "adminUi.platformAudit.actions.supportReopened",
  "support.closed": "adminUi.platformAudit.actions.supportClosed",
};

const TARGET_TYPES: Record<string, MessageKey> = {
  user: "adminUi.platformAudit.targets.user",
  workspace: "adminUi.platformAudit.targets.workspace",
  billing: "adminUi.platformAudit.targets.billing",
  support_request: "adminUi.platformAudit.targets.supportRequest",
};

const REASONS: Record<string, MessageKey> = {
  workspace_deleted: "adminUi.platformAudit.reasons.workspaceDeleted",
  account_deleted: "adminUi.platformAudit.reasons.accountDeleted",
  admin: "adminUi.platformAudit.reasons.admin",
};

const ROLES: Record<string, MessageKey> = { admin: "adminUi.users.roles.admin", user: "adminUi.users.roles.user" };

function labelFor(map: Record<string, MessageKey>, value: string, t: (key: MessageKey) => string): string {
  const key = map[value];
  return key ? t(key) : value;
}

const DANGER = new Set(["user.banned", "user.removed", "user.deleted_by_admin", "account.deleted", "workspace.deleted", "user.password_set"]);

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : null);

function target(row: PlatformAuditRow) {
  const d = row.details;
  if (row.targetType === "workspace") return text(d.name) ?? row.targetId?.slice(0, 8) ?? "—";
  return text(d.targetEmail) ?? text(d.email) ?? row.targetId?.slice(0, 12) ?? "—";
}

function summary(row: PlatformAuditRow, t: ReturnType<typeof useLocale>["t"], n: (value: number) => string) {
  const d = row.details;
  switch (row.action) {
    case "user.banned":
      return (
        [text(d.reason), d.expiresInSeconds ? t("adminUi.platformAudit.summary.forDays", { days: n(Math.round(Number(d.expiresInSeconds) / 86_400)) }) : null]
          .filter(Boolean)
          .join(" · ") || null
      );
    case "user.role_changed":
    case "user.created":
      return d.role ? t("adminUi.platformAudit.summary.role", { role: labelFor(ROLES, text(d.role) ?? "", t) }) : null;
    case "user.updated":
      return Array.isArray(d.fields) ? t("adminUi.platformAudit.summary.fields", { fields: d.fields.join(", ") }) : null;
    case "workspace.deleted":
      return [
        text(d.reason) ? labelFor(REASONS, text(d.reason) as string, t) : null,
        d.transactions !== undefined ? t("adminUi.platformAudit.summary.transactions", { count: n(Number(d.transactions)) }) : null,
        d.files ? t("adminUi.platformAudit.summary.files", { count: n(Number(d.files)) }) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "account.deleted":
    case "user.deleted_by_admin":
      return Array.isArray(d.workspacesDeleted) ? t("adminUi.platformAudit.summary.workspacesDeleted", { count: n(d.workspacesDeleted.length) }) : null;
    default:
      return null;
  }
}

/** Admin actions on users and deletions of accounts and workspaces: the installation's own audit trail. */
export function PlatformAuditSection({ items }: { items: PlatformAuditRow[] }) {
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const systemLabel = t("adminUi.platformAudit.system");
  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-sm font-semibold">{t("adminUi.platformAudit.title")}</h2>
        <p className="text-xs text-muted-foreground">{t("adminUi.platformAudit.description")}</p>
      </div>
      <AdminTable
        headers={[
          t("adminUi.platformAudit.columns.when"),
          t("adminUi.platformAudit.columns.action"),
          t("adminUi.platformAudit.columns.by"),
          t("adminUi.platformAudit.columns.target"),
          t("adminUi.platformAudit.columns.details"),
          t("adminUi.platformAudit.columns.ip"),
        ]}
        empty={
          items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <ShieldAlert className="size-4" />
              </span>
              <p className="text-sm font-medium">{t("adminUi.platformAudit.emptyTitle")}</p>
              <p className="max-w-sm text-xs text-muted-foreground">{t("adminUi.platformAudit.emptyDescription")}</p>
            </div>
          ) : undefined
        }
      >
        {items.map((row) => (
          <tr key={row.id}>
            <td className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(row.createdAt, locale)}</td>
            <td className="text-xs">
              <span className="flex flex-col gap-0.5">
                <span className="flex items-center gap-1.5">
                  {labelFor(LABELS, row.action, t)}
                  {DANGER.has(row.action) && (
                    <Badge variant="error" size="sm">
                      !
                    </Badge>
                  )}
                </span>
                <span dir="ltr" className="text-start font-mono rtl:text-right text-[11px] text-muted-foreground">
                  {row.action}
                </span>
              </span>
            </td>
            <td dir="ltr" className="max-w-48 truncate text-start text-xs rtl:text-right">
              {row.actorEmail ?? row.actorId?.slice(0, 12) ?? systemLabel}
            </td>
            <td className="max-w-48 truncate text-xs">
              <Badge variant="outline" className="me-1 capitalize">
                {labelFor(TARGET_TYPES, row.targetType, t)}
              </Badge>
              {target(row)}
            </td>
            <td className="max-w-64 truncate text-xs text-muted-foreground">{summary(row, t, n) ?? t("adminUi.common.dash")}</td>
            <td dir="ltr" className="font-mono rtl:text-right text-[11px] text-muted-foreground">
              {row.ip ?? t("adminUi.common.dash")}
            </td>
          </tr>
        ))}
      </AdminTable>
    </section>
  );
}
