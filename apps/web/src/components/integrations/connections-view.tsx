"use client";

import { latinDigitsLocale } from "@financeos/core";
import { Activity, CircleAlert, History, Landmark, Plug, PlugZap, RefreshCw, Sparkles, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyState, StatCard, StatusBadge } from "@/components/app/blocks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Account, Project } from "@/lib/api/types";
import type { CatalogEntry, Connection, SyncStart } from "@/lib/api/types/integrations";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { ConnectDialog } from "./connection-form";
import { CATEGORY_ORDER, CapabilityChips, HealthBadge, ProviderTile, providerIcon, useProviderName } from "./shared";

export function ConnectionsView({
  connections,
  catalog,
  accounts,
  projects,
}: {
  connections: Connection[];
  catalog: CatalogEntry[];
  accounts: Account[];
  projects: Project[];
}) {
  const { t } = useLocale();
  const { canManage, locale, dateLocale } = useApp();
  const providerName = useProviderName();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [connecting, setConnecting] = useState<CatalogEntry | null>(null);

  // `?connect=<provider>` opens the connect form (links from docs and empty states).
  useEffect(() => {
    const provider = searchParams.get("connect");
    if (!provider || !canManage) return;
    const entry = catalog.find((e) => e.provider === provider && e.connectable);
    if (entry) setConnecting(entry);
    router.replace(pathname, { scroll: false });
  }, [searchParams, catalog, canManage, router, pathname]);

  const active = connections.filter((c) => c.status !== "disconnected");
  const attention = active.filter((c) => c.health === "failing" || c.health === "degraded" || c.health === "stale");
  const records = connections.reduce((sum, c) => sum + c.recordsTotal, 0);
  const lastSync = connections
    .map((c) => c.lastSyncedAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);
  const demos = catalog.filter((e) => e.provider === "demo_bank" || e.provider === "demo_payments");

  return (
    <div className="space-y-6">
      {connections.length === 0 ? (
        <EmptyState
          icon={Plug}
          title={t("integrations.connectionsView.connectTheAppsYourMoneyFlows")}
          description={<>{t("integrations.connectionsView.captureIsWhatYouTypeScan")}</>}
          action={
            canManage ? (
              <div className="flex flex-wrap justify-center gap-2">
                {demos.map((entry) => (
                  <Button key={entry.provider} size="sm" variant={entry.provider === "demo_bank" ? "default" : "outline"} onClick={() => setConnecting(entry)}>
                    <Sparkles className="size-3.5" /> {t("integrations.connectionsView.try")} {providerName(entry)}
                  </Button>
                ))}
                <Button size="sm" variant="outline" render={<Link href="/integrations/import" />}>
                  <Upload className="size-3.5" /> {t("integrations.connectionsView.importAStatement")}
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t("integrations.connectionsView.askAWorkspaceOwnerOrAdmin")}</p>
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard
              icon={PlugZap}
              label={t("integrations.connectionsView.connected")}
              value={active.length.toLocaleString(latinDigitsLocale(locale))}
              hint={t("integrations.connectionsView.disconnectedCount", { count: connections.length - active.length })}
              tone="good"
            />
            <StatCard
              icon={CircleAlert}
              label={t("integrations.connectionsView.needAttention")}
              value={attention.length.toLocaleString(latinDigitsLocale(locale))}
              hint={attention.length ? attention.map((c) => c.name).join(", ") : t("integrations.connectionsView.allHealthy")}
              tone={attention.some((c) => c.health === "failing") ? "danger" : attention.length ? "warn" : "default"}
              href={attention.length ? "/integrations/sync-history?status=failed,partial" : undefined}
            />
            <StatCard
              icon={Landmark}
              label={t("integrations.connectionsView.recordsImported")}
              value={records.toLocaleString(latinDigitsLocale(locale))}
              hint={t("integrations.connectionsView.acrossEveryConnection")}
              href="/transactions?source=integration&period=all_time"
            />
            <StatCard
              icon={History}
              label={t("integrations.connectionsView.lastSync")}
              value={lastSync ? timeAgo(lastSync, dateLocale) : "—"}
              hint={t("integrations.connectionsView.seeEveryRun")}
              href="/integrations/sync-history"
            />
          </div>
          <section className="space-y-2">
            <h2 className="px-1 text-xs font-medium text-muted-foreground">{t("integrations.connectionsView.yourConnections")}</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {connections.map((connection) => (
                <ConnectionCard key={connection.id} connection={connection} />
              ))}
            </div>
          </section>
        </>
      )}

      <Catalog catalog={catalog} onConnect={setConnecting} />
      <ConnectDialog
        entry={connecting}
        open={connecting !== null}
        onOpenChange={(open) => !open && setConnecting(null)}
        accounts={accounts}
        projects={projects}
      />
    </div>
  );
}

function ConnectionCard({ connection }: { connection: Connection }) {
  const { t } = useLocale();
  const { canManage, locale, dateLocale } = useApp();
  const providerName = useProviderName();
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const canSync = canManage && connection.capabilities.sync && connection.status !== "disconnected";

  const syncNow = async () => {
    setSyncing(true);
    try {
      const result = await clientApi<SyncStart>(`/integrations/${connection.id}/sync`, { method: "POST" });
      toast.success(result.status === "queued" ? t("integrations.connectionsView.syncStarted") : t("integrations.connectionsView.aSyncIsAlreadyRunning"), {
        action: result.runId
          ? { label: t("integrations.connectionsView.follow"), onClick: () => router.push(`/integrations/${connection.id}?tab=runs&run=${result.runId}`) }
          : undefined,
      });
      invalidateApiCache("/integrations");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSyncing(false);
    }
  };

  const lastLine = connection.lastSyncedAt
    ? t("integrations.connectionsView.syncedTime", { time: timeAgo(connection.lastSyncedAt, dateLocale) })
    : connection.capabilities.sync
      ? t("integrations.connectionsView.notSyncedYet")
      : connection.capabilities.webhook
        ? t("integrations.connectionsView.waitingForTheFirstEvent")
        : t("integrations.connectionsView.neverUsed");

  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border border-border bg-card p-4", connection.status === "disconnected" && "opacity-75")}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/integrations/${connection.id}`} className="flex min-w-0 items-center gap-2.5 hover:opacity-90">
          <ProviderTile icon={connection.icon} category={connection.category} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{connection.name}</p>
            <p className="truncate text-xs text-muted-foreground">{providerName(connection)}</p>
          </div>
        </Link>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge
            status={connection.status}
            label={connection.status === "needs_attention" ? t("integrations.connectionsView.needsAttention") : undefined}
          />
          {connection.status !== "disconnected" && <HealthBadge health={connection.health} />}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted-foreground">{t("integrations.connectionsView.records")}</dt>
        <dd className="text-end tabular-nums">{connection.recordsTotal.toLocaleString(latinDigitsLocale(locale))}</dd>
        <dt className="text-muted-foreground">{t("integrations.connectionsView.account")}</dt>
        <dd className="truncate text-end">{connection.accountName ?? t("integrations.connectionsView.chosenPerRecord")}</dd>
        <dt className="text-muted-foreground">{t("integrations.connectionsView.mode")}</dt>
        <dd className="text-end">
          {connection.trustLevel === "trusted" ? t("integrations.connectionsView.postsAutomatically") : t("integrations.connectionsView.reviewFirst")}
        </dd>
      </dl>
      {connection.errorMessage && connection.status !== "disconnected" && (
        <p className="line-clamp-2 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300">{connection.errorMessage}</p>
      )}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-3">
        <span className="flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">
          <Activity className="size-3.5 shrink-0" />
          {lastLine}
        </span>
        <div className="flex shrink-0 gap-1.5">
          {canSync && (
            <Button size="xs" variant="outline" loading={syncing} onClick={() => void syncNow()}>
              <RefreshCw className="size-3.5" /> {t("integrations.connectionsView.syncNow")}
            </Button>
          )}
          <Button size="xs" variant="ghost" render={<Link href={`/integrations/${connection.id}`} />}>
            {t("integrations.connectionsView.open")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Catalog({ catalog, onConnect }: { catalog: CatalogEntry[]; onConnect: (entry: CatalogEntry) => void }) {
  const { t } = useLocale();
  const { canManage } = useApp();
  const providerName = useProviderName();
  const byCategory = (a: CatalogEntry, b: CatalogEntry) =>
    CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.displayName.localeCompare(b.displayName);
  // What can be connected today gets a card; the roadmap is one quiet line.
  const ready = catalog.filter((entry) => entry.available).sort(byCategory);
  const soon = catalog.filter((entry) => !entry.available).sort(byCategory);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold">{t("integrations.connectionsView.addAConnection")}</h2>
        <p className="text-xs text-muted-foreground">
          {canManage
            ? t("integrations.connectionsView.everythingImportedIsCheckedForDuplicates")
            : t("integrations.connectionsView.onlyWorkspaceOwnersAndAdminsCan")}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ready.map((entry) => (
          <CatalogCard key={entry.provider} entry={entry} canManage={canManage} onConnect={() => onConnect(entry)} />
        ))}
      </div>
      {soon.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-xs text-muted-foreground">{t("integrations.connectionsView.comingSoon")}</span>
          {soon.map((entry) => {
            const Icon = providerIcon(entry.icon);
            return (
              <span
                key={entry.provider}
                title={entry.description}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground"
              >
                <Icon className="size-3.5" aria-hidden />
                {providerName(entry)}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CatalogCard({ entry, canManage, onConnect }: { entry: CatalogEntry; canManage: boolean; onConnect: () => void }) {
  const { t } = useLocale();
  const providerName = useProviderName();
  let action: React.ReactNode;
  if (!entry.available) {
    action = (
      <Badge variant="secondary" size="sm">
        {t("integrations.connectionsView.comingSoon")}
      </Badge>
    );
  } else if (entry.href) {
    action = (
      <Button size="xs" variant="outline" render={<Link href={entry.href} />}>
        <Upload className="size-3.5" /> {t("integrations.connectionsView.importAFile")}
      </Button>
    );
  } else if (entry.connectable && canManage) {
    action = (
      <Button size="xs" variant="outline" onClick={onConnect}>
        <Plug className="size-3.5" /> {t("integrations.connectionsView.connect")}
      </Button>
    );
  }
  return (
    <div className={cn("flex flex-col gap-2 rounded-xl border border-border bg-card p-4", !entry.available && "bg-card/50")}>
      <div className="flex items-start gap-2.5">
        <span className={cn(!entry.available && "opacity-60")}>
          <ProviderTile icon={entry.icon} category={entry.category} />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm font-medium", !entry.available && "text-muted-foreground")}>{providerName(entry)}</p>
          <p className="line-clamp-2 text-xs text-muted-foreground">{entry.description}</p>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <CapabilityChips capabilities={entry.capabilities} />
        {action}
      </div>
    </div>
  );
}
