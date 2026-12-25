"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import Link from "next/link";
import { relativeTime } from "@/components/accounts/relative-time";
import { useApp } from "@/components/app/app-context";
import { Section } from "@/components/app/blocks";
import { cn } from "@/lib/cn";
import { formatDateTime, timeAgo } from "@/lib/format";
import { formatDate, formatNumber, isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";

export type AdminSystem = {
  version: string;
  environment: string;
  node: string;
  uptimeSeconds: number;
  database: { ok: boolean; latencyMs: number; poolMax: number };
  migrations: { applied: number; expected: number; pending: string[]; lastAppliedAt: number | null } | null;
  ready: boolean;
  worker: { mode: string; heartbeat: { at: string; instance: string; ageSeconds: number; healthy: boolean } | null };
  schedules: Array<{ name: string; lastSlot: string; runs: number }>;
  observability: { errorReporting: boolean; logFormat: string; trustProxy: string };
};

function Row({ label, ok, children }: { label: string; ok?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2 last:border-b-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {ok !== undefined &&
          (ok ? <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden /> : <CircleAlert className="size-3.5 text-amber-600" aria-hidden />)}
        {label}
      </dt>
      <dd className="min-w-0 text-end text-sm">{children}</dd>
    </div>
  );
}

/** Admin overview: whether this installation is healthy — migrations, database, worker, schedules, error reporting. */
export function SystemStatus({ data }: { data: AdminSystem }) {
  const { dateLocale } = useApp();
  const { locale, t } = useLocale();
  const heartbeat = data.worker.heartbeat;
  const pending = data.migrations?.pending ?? [];
  const number = (value: number) => formatNumber(value, locale);
  const age = (value: string) => (locale === "en" ? timeAgo(value, dateLocale) : relativeTime(value, locale));
  const timestamp = (value: number) =>
    locale === "en"
      ? formatDateTime(new Date(value).toISOString(), dateLocale)
      : formatDate(value, locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  const seconds = data.uptimeSeconds;
  const uptime =
    seconds < 3600
      ? t("admin.status.minutes", { count: number(Math.round(seconds / 60)) })
      : seconds < 86_400
        ? t("admin.status.hours", { count: number(Math.round(seconds / 3600)) })
        : t("admin.status.days", { count: number(Math.round(seconds / 86_400)) });
  const summary = t("admin.status.summary", {
    version: isolateText(data.version),
    environment: isolateText(data.environment),
    node: isolateText(data.node),
    uptime,
  });
  return (
    <Section title={t("admin.status.title")} hint={summary}>
      <div className="grid gap-x-8 md:grid-cols-2">
        <dl>
          <Row label={t("admin.status.ready")} ok={data.ready}>
            {t(data.ready ? "admin.status.yes" : "admin.status.notReady")}
          </Row>
          <Row label={t("admin.status.database")} ok={data.database.ok}>
            {data.database.ok
              ? t("admin.status.databaseDetails", { latency: number(data.database.latencyMs), poolMax: number(data.database.poolMax) })
              : t("admin.status.unreachable")}
          </Row>
          <Row label={t("admin.status.migrations")} ok={pending.length === 0 && data.migrations !== null}>
            {data.migrations
              ? pending.length
                ? t("admin.status.pending", { count: number(pending.length), names: isolateText(pending.join(", ")) })
                : data.migrations.lastAppliedAt
                  ? t("admin.status.appliedWithDate", { count: number(data.migrations.applied), date: timestamp(data.migrations.lastAppliedAt) })
                  : t("admin.status.applied", { count: number(data.migrations.applied) })
              : t("admin.status.unknown")}
          </Row>
        </dl>
        <dl>
          <Row label={t("admin.status.worker", { mode: isolateText(data.worker.mode) })} ok={Boolean(heartbeat?.healthy)}>
            {heartbeat ? t(heartbeat.healthy ? "admin.status.running" : "admin.status.silent", { when: age(heartbeat.at) }) : t("admin.status.noHeartbeat")}
          </Row>
          <Row label={t("admin.status.errorReporting")} ok={data.observability.errorReporting}>
            {data.observability.errorReporting ? t("admin.status.sentryOn") : t("admin.status.sentryOff", { setting: isolateText("SENTRY_DSN") })}
          </Row>
          <Row label={t("admin.status.logs")}>
            {t("admin.status.logDetails", {
              format: data.observability.logFormat === "json" ? isolateText("JSON") : t("admin.status.text"),
              value: isolateText(data.observability.trustProxy),
            })}
          </Row>
        </dl>
      </div>
      {data.schedules.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {data.schedules.slice(0, 12).map((schedule) => (
            <Link
              key={schedule.name}
              href="/admin/jobs"
              className={cn(
                "rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground",
              )}
              title={t("admin.status.runs", { count: number(schedule.runs) })}
            >
              {t("admin.status.schedule", { name: isolateText(schedule.name), when: age(schedule.lastSlot) })}
            </Link>
          ))}
        </div>
      )}
    </Section>
  );
}
