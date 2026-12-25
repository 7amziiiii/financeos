"use client";

import { Activity, Ban, Bot, Building2, CheckCircle2, CircleAlert, Database, LogOut, Play, RotateCcw, Shield, Trash2, UserCog, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authErrorMessage } from "@/app/(auth)/auth-form";
import { featureLabel } from "@/components/ai/insights-view";
import { EmptyNote, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { BarsChart, SERIES } from "@/components/charts/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clientApi, errorMessage } from "@/lib/api/client";
import { authClient } from "@/lib/auth-client";
import { formatDateTime, timeAgo } from "@/lib/format";
import { formatNumber, isolateText, type MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { AdminTable } from "./admin-page";
import { DeleteUserDialog } from "./delete-user-dialog";

export type AdminOverview = {
  users: number;
  workspaces: number;
  transactions: number;
  activeSessions: number;
  ai: { configured: boolean; provider: string; model: string | null; callsThisMonth: number; costThisMonthUsd: number; failuresThisMonth: number };
  jobs: Record<string, number>;
  events: { pending: number; failed: number };
  integrations: Record<string, number>;
  database: { size: string };
  storage: string;
  worker: string;
  signUp: string;
};

const usd = (value: number) => `$${value.toFixed(2)}`;

const JOB_STATUS_KEYS: Record<string, MessageKey> = {
  queued: "adminUi.jobs.statuses.queued",
  running: "adminUi.jobs.statuses.running",
  succeeded: "adminUi.jobs.statuses.succeeded",
  failed: "adminUi.jobs.statuses.failed",
  dead: "adminUi.jobs.statuses.dead",
};

const RUN_STATUS_KEYS: Record<string, MessageKey> = {
  succeeded: "adminUi.integrations.runStatuses.succeeded",
  failed: "adminUi.integrations.runStatuses.failed",
  running: "adminUi.integrations.runStatuses.running",
  partial: "adminUi.integrations.runStatuses.partial",
  queued: "adminUi.integrations.runStatuses.queued",
  cancelled: "adminUi.integrations.runStatuses.cancelled",
};

const ACTOR_KEYS: Record<string, MessageKey> = {
  user: "adminUi.audit.actors.user",
  system: "adminUi.audit.actors.system",
  admin: "adminUi.audit.actors.admin",
};

const ROLE_KEYS: Record<string, MessageKey> = {
  admin: "adminUi.users.roles.admin",
  user: "adminUi.users.roles.user",
};

const KIND_KEYS: Record<string, MessageKey> = {
  personal: "adminUi.workspaces.kinds.personal",
  business: "adminUi.workspaces.kinds.business",
};

/** Scheduled tasks by the name the API registers them under; an unknown one shows the API's own description. */
const TASK_KEYS: Record<string, MessageKey> = {
  "ai.recurring": "adminUi.jobs.tasks.aiRecurring",
  "ai.anomalies": "adminUi.jobs.tasks.aiAnomalies",
  "reports.weekly": "adminUi.jobs.tasks.reportsWeekly",
  "reports.monthly": "adminUi.jobs.tasks.reportsMonthly",
  "billing.daily": "adminUi.jobs.tasks.billingDaily",
  "integrations.schedule": "adminUi.jobs.tasks.integrationsSchedule",
  "system.prune": "adminUi.jobs.tasks.systemPrune",
  "system.prune-ops": "adminUi.jobs.tasks.systemPruneOps",
  "planning.reminders": "adminUi.jobs.tasks.planningReminders",
  "planning.budget_alerts": "adminUi.jobs.tasks.planningBudgetAlerts",
  "wealth.receivables": "adminUi.jobs.tasks.wealthReceivables",
};

function labelFor(map: Record<string, MessageKey>, value: string, t: (key: MessageKey) => string): string {
  const key = map[value];
  return key ? t(key) : value;
}

export function AdminOverviewView({ data }: { data: AdminOverview }) {
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const failingIntegrations = (data.integrations.error ?? 0) + (data.integrations.needs_attention ?? 0);
  const workerLabel = data.worker === "in-process" ? t("adminUi.overview.instance.workerInProcess") : t("adminUi.overview.instance.workerExternal");
  const signUpLabel = data.signUp === "open" ? t("adminUi.overview.instance.signUpOpen") : t("adminUi.overview.instance.signUpClosed");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          icon={Users}
          label={t("adminUi.overview.stats.users")}
          value={n(data.users)}
          hint={t("adminUi.overview.hints.activeSessions", { count: n(data.activeSessions) })}
          href="/admin/users"
        />
        <StatCard
          icon={Building2}
          label={t("adminUi.overview.stats.workspaces")}
          value={n(data.workspaces)}
          hint={t("adminUi.overview.hints.transactions", { count: n(data.transactions) })}
          href="/admin/workspaces"
        />
        <StatCard
          icon={Bot}
          label={t("adminUi.overview.stats.aiMonth")}
          value={usd(data.ai.costThisMonthUsd)}
          hint={
            data.ai.configured
              ? t("adminUi.overview.hints.aiCalls", { count: n(data.ai.callsThisMonth), model: data.ai.model ?? "" })
              : t("adminUi.overview.hints.noProvider")
          }
          href="/admin/ai"
          tone={data.ai.failuresThisMonth ? "warn" : "default"}
        />
        <StatCard
          icon={Activity}
          label={t("adminUi.overview.stats.jobQueue")}
          value={n(data.jobs.queued ?? 0)}
          hint={t("adminUi.overview.hints.deadRunning", { dead: n(data.jobs.dead ?? 0), running: n(data.jobs.running ?? 0) })}
          href="/admin/jobs"
          tone={data.jobs.dead ? "danger" : "default"}
        />
        <StatCard
          icon={failingIntegrations ? CircleAlert : CheckCircle2}
          label={t("adminUi.overview.stats.integrations")}
          value={n(Object.values(data.integrations).reduce((a, b) => a + b, 0))}
          hint={failingIntegrations ? t("adminUi.overview.hints.needAttention", { count: n(failingIntegrations) }) : t("adminUi.overview.hints.allHealthy")}
          href="/admin/integrations"
          tone={failingIntegrations ? "warn" : "good"}
        />
        <StatCard
          icon={Database}
          label={t("adminUi.overview.stats.database")}
          value={isolateText(data.database.size)}
          hint={t("adminUi.overview.hints.eventsPending", { count: n(data.events.pending) })}
          tone={data.events.failed ? "warn" : "default"}
        />
      </div>
      <Section title={t("adminUi.overview.instance.title")}>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {[
            {
              label: t("adminUi.overview.instance.aiProvider"),
              value: data.ai.configured
                ? t("adminUi.overview.instance.aiValue", { provider: data.ai.provider, model: data.ai.model ?? "" })
                : t("adminUi.overview.instance.aiNone"),
              href: "/admin/ai",
            },
            { label: t("adminUi.overview.instance.fileStorage"), value: data.storage, href: "/admin/storage" },
            { label: t("adminUi.overview.instance.worker"), value: workerLabel, href: "/admin/jobs" },
            { label: t("adminUi.overview.instance.signUp"), value: signUpLabel },
            { label: t("adminUi.overview.instance.failedEvents"), value: n(data.events.failed), href: "/admin/jobs" },
            { label: t("adminUi.overview.instance.aiFailures"), value: n(data.ai.failuresThisMonth), href: "/admin/ai" },
          ].map(({ label, value, href }) => (
            <div key={label} className="flex justify-between gap-3 border-b border-border/60 pb-2">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="min-w-0 truncate text-end">
                {href ? (
                  <Link href={href} className="underline-offset-4 hover:underline">
                    {value}
                  </Link>
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  banned: boolean;
  banReason: string | null;
  createdAt: string;
  workspaces: number;
  lastSeen: string | null;
};

export function AdminUsersView({ page, currentUserId }: { page: { items: AdminUser[]; total: number }; currentUserId: string }) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; email: string } | null>(null);

  const act = async (id: string, work: () => Promise<{ error?: { message?: string } | null }>, done: string) => {
    setBusy(id);
    const result = await work();
    setBusy(null);
    if (result.error)
      return toast.error(
        locale === "en" ? (result.error.message ?? t("adminUi.common.didNotWork")) : authErrorMessage(result.error, t("adminUi.common.didNotWork"), t),
      );
    toast.success(done);
    router.refresh();
  };

  return (
    <div className="space-y-3">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          router.push(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`);
        }}
        className="flex max-w-sm gap-2"
      >
        <Input size="sm" placeholder={t("adminUi.users.searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Button size="sm" type="submit" variant="outline">
          {t("adminUi.users.search")}
        </Button>
      </form>
      <AdminTable
        headers={[
          t("adminUi.users.columns.user"),
          t("adminUi.users.columns.role"),
          t("adminUi.users.columns.workspaces"),
          t("adminUi.users.columns.lastSeen"),
          t("adminUi.users.columns.joined"),
          { label: t("adminUi.users.columns.actions"), align: "right" },
        ]}
      >
        {page.items.map((user) => (
          <tr key={user.id}>
            <td className="max-w-0 min-w-48">
              <p className="truncate font-medium">{user.name}</p>
              <p dir="ltr" className="truncate text-start text-xs rtl:text-right text-muted-foreground">
                {user.email}
              </p>
            </td>
            <td>
              <span className="flex items-center gap-1.5">
                <Badge variant={user.role === "admin" ? "info" : "outline"} className="capitalize">
                  {labelFor(ROLE_KEYS, user.role, t)}
                </Badge>
                {user.banned && <Badge variant="error">{t("adminUi.users.suspended")}</Badge>}
              </span>
            </td>
            <td className="tabular-nums">{n(user.workspaces)}</td>
            <td className="text-xs text-muted-foreground">{user.lastSeen ? timeAgo(user.lastSeen, locale) : t("adminUi.common.dash")}</td>
            <td className="text-xs text-muted-foreground">{formatDateTime(user.createdAt, locale)}</td>
            <td className="text-end">
              {user.id !== currentUserId && (
                <div className="flex justify-end gap-1">
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={busy === user.id}
                    onClick={() =>
                      void act(
                        user.id,
                        () => authClient.admin.setRole({ userId: user.id, role: user.role === "admin" ? "user" : "admin" }),
                        user.role === "admin" ? t("adminUi.users.adminRemoved") : t("adminUi.users.madeAdmin"),
                      )
                    }
                  >
                    <UserCog className="size-3.5" /> {user.role === "admin" ? t("adminUi.users.revokeAdmin") : t("adminUi.users.makeAdmin")}
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={busy === user.id}
                    onClick={() => void act(user.id, () => authClient.admin.revokeUserSessions({ userId: user.id }), t("adminUi.users.signedOut"))}
                  >
                    <LogOut className="size-3.5" /> {t("adminUi.users.signOut")}
                  </Button>
                  {user.banned ? (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={busy === user.id}
                      onClick={() => void act(user.id, () => authClient.admin.unbanUser({ userId: user.id }), t("adminUi.users.accessRestored"))}
                    >
                      {t("adminUi.users.restore")}
                    </Button>
                  ) : (
                    <Button
                      size="xs"
                      variant="destructive-outline"
                      disabled={busy === user.id}
                      onClick={() => {
                        const reason = window.prompt(t("adminUi.users.suspendPrompt", { email: user.email }));
                        if (reason !== null)
                          void act(
                            user.id,
                            () => authClient.admin.banUser({ userId: user.id, banReason: reason || "Suspended by admin" }),
                            t("adminUi.users.userSuspended"),
                          );
                      }}
                    >
                      <Ban className="size-3.5" /> {t("adminUi.users.suspend")}
                    </Button>
                  )}
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={busy === user.id}
                    onClick={() => setDeleting({ id: user.id, email: user.email })}
                    aria-label={t("adminUi.users.deleteLabel", { email: user.email })}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              )}
            </td>
          </tr>
        ))}
      </AdminTable>
      <p className="text-xs text-muted-foreground">{t("adminUi.users.total", { count: n(page.total) })}</p>
      <DeleteUserDialog user={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
    </div>
  );
}

type AdminWorkspace = {
  id: string;
  name: string;
  kind: string;
  baseCurrency: string;
  createdAt: string;
  members: number;
  transactions: number;
  connections: number;
  aiCostUsd: number;
  owner: string | null;
};

export function AdminWorkspacesView({ page }: { page: { items: AdminWorkspace[]; total: number } }) {
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const headerKeys = {
    workspace: "adminUi.workspaces.columns.workspace",
    kind: "adminUi.workspaces.columns.kind",
    owner: "adminUi.workspaces.columns.owner",
    members: "adminUi.workspaces.columns.members",
    transactions: "adminUi.workspaces.columns.transactions",
    integrations: "adminUi.workspaces.columns.integrations",
    aiMonth: "adminUi.workspaces.columns.aiMonth",
    created: "adminUi.workspaces.columns.created",
  } as const satisfies Record<string, MessageKey>;
  const c = (key: keyof typeof headerKeys) => t(headerKeys[key]);
  return (
    <AdminTable
      headers={[
        c("workspace"),
        c("kind"),
        c("owner"),
        { label: c("members"), align: "right" },
        { label: c("transactions"), align: "right" },
        { label: c("integrations"), align: "right" },
        { label: c("aiMonth"), align: "right" },
        c("created"),
      ]}
    >
      {page.items.map((ws) => (
        <tr key={ws.id}>
          <td className="font-medium">{ws.name}</td>
          <td>
            <Badge variant="outline" className="capitalize">
              {labelFor(KIND_KEYS, ws.kind, t)}
            </Badge>{" "}
            <span className="text-xs text-muted-foreground">{ws.baseCurrency}</span>
          </td>
          <td className="text-xs text-muted-foreground">{ws.owner ?? t("adminUi.common.dash")}</td>
          <td className="text-end tabular-nums">{n(ws.members)}</td>
          <td className="text-end tabular-nums">{n(ws.transactions)}</td>
          <td className="text-end tabular-nums">{n(ws.connections)}</td>
          <td className="text-end tabular-nums">{usd(ws.aiCostUsd)}</td>
          <td className="text-xs text-muted-foreground">{formatDateTime(ws.createdAt, locale)}</td>
        </tr>
      ))}
    </AdminTable>
  );
}

type Job = {
  id: string;
  type: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  runAt: string;
  lastError: string | null;
  createdAt: string;
  finishedAt: string | null;
  dedupeKey: string | null;
};
type Schedule = { name: string; cron: string; description: string; lastRun: { at: string; ok: boolean; error?: string } | null };

export function AdminJobsView({ data }: { data: { stats: Record<string, number>; registered: string[]; schedules: Schedule[]; items: Job[] } }) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const jobStatus = (status: string) => labelFor(JOB_STATUS_KEYS, status, t);
  const retry = async (id: string) => {
    try {
      await clientApi(`/admin/jobs/${id}/retry`, { method: "POST" });
      toast.success(t("adminUi.jobs.queuedAgain"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const run = async (name: string) => {
    try {
      // The task's own failure comes back in the answer, not as an HTTP error.
      const task = await clientApi<Schedule | null>("/admin/schedules/run", { method: "POST", body: { name } });
      if (task?.lastRun?.ok === false) toast.error(task.lastRun.error ?? t("adminUi.common.didNotWork"));
      else toast.success(t("adminUi.jobs.ran", { name }));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["queued", "running", "succeeded", "failed", "dead"].map((status) => (
          <a key={status} href={`/admin/jobs?status=${status}`} className="rounded-full bg-muted px-3 py-1 text-xs hover:bg-accent">
            {jobStatus(status)} <span className="tabular-nums text-muted-foreground">{n(data.stats[status] ?? 0)}</span>
          </a>
        ))}
      </div>
      <Section title={t("adminUi.jobs.scheduledTitle")} hint={t("adminUi.jobs.scheduledHint")}>
        <AdminTable
          headers={[t("adminUi.jobs.columns.task"), t("adminUi.jobs.columns.schedule"), t("adminUi.jobs.columns.lastRun"), { label: "", align: "right" }]}
        >
          {data.schedules.map((task) => (
            <tr key={task.name}>
              <td>
                <p className="font-medium">{task.name}</p>
                <p className="text-xs text-muted-foreground">{TASK_KEYS[task.name] ? t(TASK_KEYS[task.name] as MessageKey) : task.description}</p>
              </td>
              <td dir="ltr" className="text-start font-mono text-xs rtl:text-right">
                {task.cron}
              </td>
              <td className="text-xs">
                {task.lastRun ? (
                  <span className={task.lastRun.ok ? "text-muted-foreground" : "text-red-600"}>
                    {task.lastRun.ok ? timeAgo(task.lastRun.at, locale) : task.lastRun.error}
                  </span>
                ) : (
                  t("adminUi.common.dash")
                )}
              </td>
              <td className="text-end">
                <Button size="xs" variant="outline" onClick={() => void run(task.name)}>
                  <Play className="size-3" /> {t("adminUi.jobs.runNow")}
                </Button>
              </td>
            </tr>
          ))}
        </AdminTable>
      </Section>
      <Section title={t("adminUi.jobs.recentTitle")}>
        <AdminTable
          headers={[
            t("adminUi.jobs.columns.type"),
            t("adminUi.jobs.columns.status"),
            t("adminUi.jobs.columns.attempts"),
            t("adminUi.jobs.columns.created"),
            t("adminUi.jobs.columns.error"),
            { label: "", align: "right" },
          ]}
        >
          {data.items.map((job) => (
            <tr key={job.id}>
              <td className="font-mono text-xs">{job.type}</td>
              <td>
                <StatusBadge status={job.status === "dead" ? "failed" : job.status} label={jobStatus(job.status)} />
              </td>
              <td className="tabular-nums">
                {job.attempts}/{job.maxAttempts}
              </td>
              <td className="text-xs text-muted-foreground">{timeAgo(job.createdAt, locale)}</td>
              <td className="max-w-72 truncate text-xs text-red-600 dark:text-red-400" title={job.lastError ?? undefined}>
                {job.lastError ?? ""}
              </td>
              <td className="text-end">
                {(job.status === "dead" || job.status === "failed") && (
                  <Button size="xs" variant="ghost" onClick={() => void retry(job.id)}>
                    <RotateCcw className="size-3" /> {t("adminUi.jobs.retry")}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </AdminTable>
      </Section>
      <p className="text-xs text-muted-foreground">{t("adminUi.jobs.registered", { types: data.registered.join(", ") || t("adminUi.common.none") })}</p>
    </div>
  );
}

type AiUsage = {
  days: number;
  byDay: Array<{ day: string; calls: number; cost: number }>;
  byFeature: Array<{ feature: string; calls: number; cost: number; inputTokens: number; outputTokens: number; failures: number; avgLatency: number }>;
  byWorkspace: Array<{ workspaceId: string | null; name: string | null; calls: number; cost: number }>;
};

export function AdminAiView({ data }: { data: AiUsage }) {
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const total = data.byDay.reduce((sum, d) => sum + d.cost, 0);
  return (
    <div className="space-y-4">
      <Section
        title={t("adminUi.ai.spendTitle", { days: data.days })}
        hint={t("adminUi.ai.spendHint", { total: usd(total), calls: n(data.byDay.reduce((s, d) => s + d.calls, 0)) })}
      >
        {data.byDay.length ? (
          <BarsChart
            data={data.byDay.map((d) => ({ label: d.day, cost: Math.round(d.cost * 100) }))}
            series={[{ key: "cost", label: t("adminUi.ai.cost"), color: SERIES.primary }]}
            format={(v) => usd(v / 100)}
            tickFormat={(label) => label.slice(5)}
            height={180}
          />
        ) : (
          <EmptyNote>{t("adminUi.ai.noCalls")}</EmptyNote>
        )}
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={t("adminUi.ai.byFeature")}>
          <AdminTable
            headers={[
              t("adminUi.ai.columns.feature"),
              { label: t("adminUi.ai.columns.calls"), align: "right" },
              { label: t("adminUi.ai.columns.tokens"), align: "right" },
              { label: t("adminUi.ai.columns.avgMs"), align: "right" },
              { label: t("adminUi.ai.columns.cost"), align: "right" },
            ]}
          >
            {data.byFeature.map((row) => (
              <tr key={row.feature}>
                <td>
                  {featureLabel(row.feature, t)}
                  {row.failures ? <span className="ms-1.5 text-xs text-red-600">{t("adminUi.ai.failed", { count: n(row.failures) })}</span> : null}
                </td>
                <td className="text-end tabular-nums">{n(row.calls)}</td>
                <td className="text-end text-xs tabular-nums">
                  {n(row.inputTokens)} / {n(row.outputTokens)}
                </td>
                <td className="text-end tabular-nums">{n(row.avgLatency)}</td>
                <td className="text-end tabular-nums">{usd(row.cost)}</td>
              </tr>
            ))}
          </AdminTable>
        </Section>
        <Section title={t("adminUi.ai.byWorkspace")}>
          <AdminTable
            headers={[
              t("adminUi.ai.columns.workspace"),
              { label: t("adminUi.ai.columns.calls"), align: "right" },
              { label: t("adminUi.ai.columns.cost"), align: "right" },
            ]}
          >
            {data.byWorkspace.map((row) => (
              <tr key={row.workspaceId ?? "none"}>
                <td>{row.name ?? t("adminUi.common.dash")}</td>
                <td className="text-end tabular-nums">{n(row.calls)}</td>
                <td className="text-end tabular-nums">{usd(row.cost)}</td>
              </tr>
            ))}
          </AdminTable>
        </Section>
      </div>
    </div>
  );
}

type AdminIntegration = {
  id: string;
  name: string;
  provider: string;
  status: string;
  workspaceName: string;
  lastSyncedAt: string | null;
  lastSuccessAt: string | null;
  consecutiveFailures: number;
  errorMessage: string | null;
  recordsTotal: number;
};

export function AdminIntegrationsView({ data }: { data: { connections: AdminIntegration[]; runsLast7Days: Record<string, number> } }) {
  const { t, locale } = useLocale();
  const n = (value: number) => formatNumber(value, locale);
  const runs = Object.entries(data.runsLast7Days)
    .map(([status, value]) => t("adminUi.integrations.runItem", { status: labelFor(RUN_STATUS_KEYS, status, t), count: n(value) }))
    .join(" · ");
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {t("adminUi.integrations.runsLabel")} {runs || t("adminUi.common.none")}
      </p>
      <AdminTable
        headers={[
          t("adminUi.integrations.columns.connection"),
          t("adminUi.integrations.columns.workspace"),
          t("adminUi.integrations.columns.status"),
          t("adminUi.integrations.columns.lastSync"),
          { label: t("adminUi.integrations.columns.failures"), align: "right" },
          { label: t("adminUi.integrations.columns.records"), align: "right" },
          t("adminUi.integrations.columns.error"),
        ]}
      >
        {data.connections.map((c) => (
          <tr key={c.id}>
            <td>
              <p className="font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">{c.provider}</p>
            </td>
            <td className="text-xs">{c.workspaceName}</td>
            <td>
              <StatusBadge status={c.status} />
            </td>
            <td className="text-xs text-muted-foreground">{c.lastSyncedAt ? timeAgo(c.lastSyncedAt, locale) : t("adminUi.integrations.never")}</td>
            <td className="text-end tabular-nums">{n(c.consecutiveFailures)}</td>
            <td className="text-end tabular-nums">{n(c.recordsTotal)}</td>
            <td className="max-w-64 truncate text-xs text-red-600 dark:text-red-400" title={c.errorMessage ?? undefined}>
              {c.errorMessage ?? ""}
            </td>
          </tr>
        ))}
      </AdminTable>
    </div>
  );
}

type AdminAuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorType: string;
  actorId: string | null;
  workspaceName: string;
  createdAt: string;
};

export function AdminAuditView({ data }: { data: { items: AdminAuditRow[] } }) {
  const { t, locale } = useLocale();
  return (
    <AdminTable
      headers={[
        t("adminUi.audit.columns.when"),
        t("adminUi.audit.columns.action"),
        t("adminUi.audit.columns.workspace"),
        t("adminUi.audit.columns.actor"),
        t("adminUi.audit.columns.entity"),
      ]}
    >
      {data.items.map((row) => (
        <tr key={row.id}>
          <td className="text-xs text-muted-foreground">{formatDateTime(row.createdAt, locale)}</td>
          <td dir="ltr" className="text-start font-mono text-xs rtl:text-right">
            {row.action}
          </td>
          <td className="text-xs">{row.workspaceName}</td>
          <td className="text-xs">
            <Badge variant="outline" className="capitalize">
              {labelFor(ACTOR_KEYS, row.actorType, t)}
            </Badge>
          </td>
          <td dir="ltr" className="max-w-40 truncate text-start rtl:text-right font-mono text-[11px] text-muted-foreground">
            {row.entityType} {row.entityId?.slice(0, 8)}
          </td>
        </tr>
      ))}
    </AdminTable>
  );
}

export { Shield };
