"use client";

import { Bot, KeyRound, Plus, ShieldCheck, Trash2, Webhook } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyNote, Section, StatusBadge } from "@/components/app/blocks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { ApiKey, ApiKeyCreated, ApiKeyScope, Connection } from "@/lib/api/types/integrations";
import { formatDateTime, timeAgo } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { CodeBlock, ConfirmDialog, CopyField } from "./shared";

/** The app's own origin, for copy-pasteable examples (known only in the browser). */
function useOrigin() {
  const [origin, setOrigin] = useState("https://your-financeos-domain");
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
}

export function ApiView({ keys, customWebhooks }: { keys: ApiKey[] | null; customWebhooks: Connection[] }) {
  const origin = useOrigin();
  return (
    <div className="space-y-4">
      <ApiKeysSection keys={keys} />
      <McpDocs origin={origin} />
      <ApiDocs origin={origin} />
      <WebhookDocs customWebhooks={customWebhooks} />
    </div>
  );
}

// -------------------------------------------------------------- API keys

const EXPIRY: Array<{ value: string; label: MessageKey }> = [
  { value: "never", label: "integrations.apiView.neverExpires" },
  { value: "30", label: "integrations.apiView.days30" },
  { value: "90", label: "integrations.apiView.days90" },
  { value: "365", label: "integrations.apiView.year1" },
];

const SCOPE_LABEL: Record<ApiKeyScope, MessageKey> = {
  read: "integrations.apiView.read",
  write: "integrations.apiView.write",
  all_workspaces: "integrations.apiView.allWorkspaces",
};

function ApiKeysSection({ keys }: { keys: ApiKey[] | null }) {
  const { t } = useLocale();
  const { canManage, dateLocale } = useApp();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [busy, setBusy] = useState(false);

  const revoke = async () => {
    if (!revoking) return;
    setBusy(true);
    try {
      await clientApi(`/api-keys/${revoking.id}`, { method: "DELETE" });
      toast.success(t("integrations.apiView.revokedKey", { name: revoking.name }));
      setRevoking(null);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title={t("integrations.apiView.apiKeys")}
      hint={t("integrations.apiView.keysLetYourOwnAppsScripts")}
      actions={
        canManage ? (
          <Button size="xs" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" /> {t("integrations.apiView.newKey")}
          </Button>
        ) : undefined
      }
    >
      {!canManage || keys === null ? (
        <EmptyNote>{t("integrations.apiView.onlyWorkspaceOwnersAndAdminsCan")}</EmptyNote>
      ) : keys.length === 0 ? (
        <EmptyNote
          action={
            <Button size="xs" variant="outline" onClick={() => setCreating(true)}>
              <KeyRound className="size-3.5" /> {t("integrations.apiView.createYourFirstKey")}
            </Button>
          }
        >
          {t("integrations.apiView.noKeysYetCreateOnePer")}
        </EmptyNote>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{t("integrations.apiView.name")}</th>
                <th className="hidden sm:table-cell">{t("integrations.apiView.key")}</th>
                <th>{t("integrations.apiView.scopes")}</th>
                <th className="hidden md:table-cell">{t("integrations.apiView.lastUsed")}</th>
                <th className="hidden lg:table-cell">{t("integrations.apiView.expires")}</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {keys.map((key) => (
                <tr key={key.id} className="[&>td]:px-3 [&>td]:py-2">
                  <td className="max-w-0">
                    <span className="block truncate font-medium">{key.name}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      {key.status !== "active" && (
                        <StatusBadge
                          status={key.status === "revoked" ? "cancelled" : "expired"}
                          label={key.status === "revoked" ? t("integrations.apiView.revoked") : t("integrations.apiView.expired")}
                        />
                      )}
                      {t("integrations.apiView.created")} {timeAgo(key.createdAt, dateLocale)}
                    </span>
                  </td>
                  <td className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                    <span dir="ltr">{key.prefix}…</span>
                  </td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {key.scopes.map((scope) => (
                        <Badge key={scope} variant={scope === "write" ? "warning" : scope === "all_workspaces" ? "info" : "outline"} size="sm">
                          {t(SCOPE_LABEL[scope])}
                        </Badge>
                      ))}
                    </span>
                  </td>
                  <td className="hidden text-xs text-muted-foreground md:table-cell">
                    {key.lastUsedAt ? timeAgo(key.lastUsedAt, dateLocale) : t("integrations.apiView.neverUsed")}
                  </td>
                  <td className="hidden text-xs text-muted-foreground lg:table-cell">
                    {key.expiresAt ? formatDateTime(key.expiresAt, dateLocale) : t("integrations.apiView.never")}
                  </td>
                  <td className="text-end">
                    {key.status === "active" && (
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t("integrations.apiView.revokeKeyNamed", { name: key.name })}
                        onClick={() => setRevoking(key)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CreateKeyDialog open={creating} onOpenChange={setCreating} />
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={t("integrations.apiView.revokeKeyQuestion", { name: revoking?.name ?? t("integrations.apiView.thisKey") })}
        description={t("integrations.apiView.everyRequestWithThisKeyIs")}
        confirmLabel={t("integrations.apiView.revokeKey")}
        busy={busy}
        onConfirm={() => void revoke()}
      />
    </Section>
  );
}

function CreateKeyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const expiryLabel = (label?: MessageKey) => (label ? t(label) : undefined);
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [write, setWrite] = useState(false);
  const [everywhere, setEverywhere] = useState(false);
  const [expiry, setExpiry] = useState("never");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ApiKeyCreated | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setWrite(false);
    setEverywhere(false);
    setExpiry("never");
    setError(null);
    setCreated(null);
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const data = await clientApi<ApiKeyCreated>("/api-keys", {
        method: "POST",
        body: {
          name: name.trim(),
          scopes: ["read", ...(write ? ["write"] : []), ...(everywhere ? ["all_workspaces"] : [])],
          expiresInDays: expiry === "never" ? null : Number(expiry),
        },
      });
      setCreated(data);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full max-w-md">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-emerald-600 dark:text-emerald-400" />
                {created.apiKey.name} {t("integrations.apiView.isReady")}
              </DialogTitle>
              <DialogDescription>{t("integrations.apiView.storeItInYourAppS")}</DialogDescription>
            </DialogHeader>
            <DialogPanel className="space-y-3">
              <CopyField
                label={t("integrations.apiView.apiKey")}
                value={created.key}
                secret
                hint={t("integrations.apiView.keyScopeHint", {
                  scopes: created.apiKey.scopes.map((scope) => t(SCOPE_LABEL[scope])).join(", "),
                  prefix: created.apiKey.prefix,
                })}
              />
            </DialogPanel>
            <DialogFooter>
              <Button size="sm" onClick={() => onOpenChange(false)}>
                {t("integrations.apiView.iVeStoredIt")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <DialogHeader>
              <DialogTitle>{t("integrations.apiView.newApiKey")}</DialogTitle>
              <DialogDescription>{t("integrations.apiView.oneKeyPerAppMakesIt")}</DialogDescription>
            </DialogHeader>
            <DialogPanel className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-name`}>{t("integrations.apiView.name")}</Label>
                <Input
                  id={`${id}-name`}
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("integrations.apiView.shopBackendZapierMonthlyScript")}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("integrations.apiView.scopes")}</Label>
                <Label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 font-normal">
                  <Checkbox checked disabled className="mt-0.5" />
                  <span>
                    {t("integrations.apiView.read")}
                    <span className="block text-[11px] text-muted-foreground">{t("integrations.apiView.accountsTransactionsAndTheMonthlySummary")}</span>
                  </span>
                </Label>
                <Label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 font-normal">
                  <Checkbox checked={write} onCheckedChange={(checked) => setWrite(checked === true)} className="mt-0.5" />
                  <span>
                    {t("integrations.apiView.write")}
                    <span className="block text-[11px] text-muted-foreground">{t("integrations.apiView.createTransactionsRevenueAndExpensesThey")}</span>
                  </span>
                </Label>
                <Label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 font-normal">
                  <Checkbox checked={everywhere} onCheckedChange={(checked) => setEverywhere(checked === true)} className="mt-0.5" />
                  <span>
                    {t("integrations.apiView.allMyWorkspaces")}
                    <span className="block text-[11px] text-muted-foreground">{t("integrations.apiView.oneKeyForPersonalAndEvery")}</span>
                  </span>
                </Label>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-expiry`}>{t("integrations.apiView.expiry")}</Label>
                <Select value={expiry} onValueChange={(v) => typeof v === "string" && setExpiry(v)}>
                  <SelectTrigger id={`${id}-expiry`}>
                    <SelectValue>{expiryLabel(EXPIRY.find((e) => e.value === expiry)?.label)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {EXPIRY.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {expiryLabel(option.label)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {error && (
                <p role="alert" className="rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive-foreground">
                  {error}
                </p>
              )}
            </DialogPanel>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                {t("integrations.apiView.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={saving} disabled={!name.trim()}>
                {t("integrations.apiView.createKey")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogPopup>
    </Dialog>
  );
}

// ------------------------------------------------------------------ docs

const ENDPOINTS: Array<{ method: "GET" | "POST"; path: string; scope: "read" | "write"; description: MessageKey }> = [
  { method: "GET", path: "/v1/workspaces", scope: "read", description: "integrations.apiView.theWorkspacesThisKeyReachesMore" },
  { method: "GET", path: "/v1/accounts", scope: "read", description: "integrations.apiView.accountsWithBalancesAccountAndBase" },
  {
    method: "GET",
    path: "/v1/transactions",
    scope: "read",
    description: "integrations.apiView.transactionsPagePagesize100FromTo",
  },
  { method: "GET", path: "/v1/summary", scope: "read", description: "integrations.apiView.thisMonthSIncomeExpenseAnd" },
  { method: "POST", path: "/v1/revenue", scope: "write", description: "integrations.apiView.recordRevenueIncomeIdempotentByExternal" },
  { method: "POST", path: "/v1/expenses", scope: "write", description: "integrations.apiView.recordAnExpenseIdempotentByExternal" },
  { method: "POST", path: "/v1/transactions", scope: "write", description: "integrations.apiView.anyLedgerTransactionIdempotentWhenExternalid" },
];

const ERRORS: Array<[string, MessageKey]> = [
  ["400 validation_failed", "integrations.apiView.theBodyIsInvalidIssuesLists"],
  ["401 missing_api_key / invalid_api_key", "integrations.apiView.noKeyOrAKeyThat"],
  ["403 insufficient_scope", "integrations.apiView.aReadOnlyKeyTriedTo"],
  ["403 workspace_not_allowed", "integrations.apiView.xWorkspaceIdNamesAWorkspace"],
  ["422 missing_account", "integrations.apiView.requiresAccount"],
  ["429 rate_limited", "integrations.apiView.moreThan120RequestsAMinute"],
];

// ------------------------------------------------------------------- MCP

const MCP_READ_TOOLS = [
  "list_workspaces",
  "get_totals_all_workspaces",
  "get_setup",
  "get_summary",
  "get_spending",
  "get_category_breakdown",
  "get_top_payees",
  "compare_periods",
  "get_balances",
  "get_net_worth",
  "get_upcoming_payments",
  "get_subscriptions",
  "get_budgets",
  "get_cash_forecast",
  "get_receivables",
  "get_liabilities",
  "get_goals",
  "search_transactions",
];
const MCP_WRITE_TOOLS = [
  "record_transaction",
  "update_transaction",
  "void_transaction",
  "attach_file_to_transaction",
  "create_category",
  "create_account",
  "create_subscription",
  "create_recurring",
  "create_budget",
  "create_goal",
  "create_rule",
  "create_receivable",
  "create_liability",
  "remember",
  "forget",
];

/**
 * Connecting an AI agent (Claude Desktop, Claude Code, Cursor…) over MCP. The
 * same API keys: read keys can ask, write keys can also record and create.
 */
function McpDocs({ origin }: { origin: string }) {
  const { t } = useLocale();
  const url = `${origin}/api/mcp`;
  const claudeCode = `claude mcp add --transport http financeos ${url} \\
  --header "Authorization: Bearer ew_live_…"`;
  const cursor = `{
  "mcpServers": {
    "financeos": {
      "url": "${url}",
      "headers": { "Authorization": "Bearer ew_live_…" }
    }
  }
}`;
  const desktop = `{
  "mcpServers": {
    "financeos": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${url}", "--header", "Authorization:\${FINANCEOS_AUTH}"],
      "env": { "FINANCEOS_AUTH": "Bearer ew_live_…" }
    }
  }
}`;
  return (
    <Section
      title={
        <span className="inline-flex items-center gap-2">
          <Bot className="size-4 text-violet-600 dark:text-violet-400" aria-hidden /> {t("integrations.apiView.aiAgentsMcp")}
        </span>
      }
      hint={t("integrations.apiView.letClaudeCursorOrAnyMcp")}
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <CopyField label={t("integrations.apiView.mcpEndpointStreamableHttp")} value={url} />
          <div className="space-y-1.5 text-xs text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.authentication")}</span> {t("integrations.apiView.createAnApiKeyAboveAnd")}{" "}
              <code dir="ltr" className="font-mono">
                Authorization: Bearer ew_live_…
              </code>
              {t("integrations.apiView.theKeyDecidesTheWorkspace")}
            </p>
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.personalAndBusinessTogether")}</span>{" "}
              {t("integrations.apiView.aKeyMadeWith")} <span className="font-medium text-foreground">{t("integrations.apiView.allMyWorkspaces")}</span>{" "}
              {t("integrations.apiView.reachesAllOfThemTheAgent")}{" "}
              <code dir="ltr" className="font-mono">
                list_workspaces
              </code>{" "}
              {t("integrations.apiView.andPasses")}{" "}
              <code dir="ltr" className="font-mono">
                workspace
              </code>{" "}
              {t("integrations.apiView.eG")}{" "}
              <code dir="ltr" className="font-mono">
                &quot;personal&quot;
              </code>
              {t("integrations.apiView.toAnyToolToPinA")}{" "}
              <code dir="ltr" className="font-mono">
                ?workspace=personal
              </code>{" "}
              {t("integrations.apiView.toTheUrl")}
            </p>
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.readKeys")}</span>{" "}
              {t("integrations.apiView.getTheQuestionsBalancesSpendingBudgets")}{" "}
              <span className="font-medium text-foreground">{t("integrations.apiView.writeKeys")}</span>{" "}
              {t("integrations.apiView.alsoRecordTransactionsAndCreateCategories")}
            </p>
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.inTheApp")}</span>{" "}
              <Link href="/ai/copilot" className="underline underline-offset-2 hover:text-foreground">
                {t("integrations.apiView.copilot")}
              </Link>{" "}
              {t("integrations.apiView.doesTheSameFromChatWith")}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium">{t("integrations.apiView.tools")}</p>
            <div className="flex flex-wrap gap-1">
              {MCP_READ_TOOLS.map((tool) => (
                <Badge key={tool} variant="outline" className="font-mono text-[10px]">
                  {tool}
                </Badge>
              ))}
              {MCP_WRITE_TOOLS.map((tool) => (
                <Badge key={tool} variant="secondary" className="font-mono text-[10px]" title={t("integrations.apiView.needsAKeyWithTheWrite")}>
                  {tool}
                </Badge>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">{t("integrations.apiView.shadedToolsNeedTheWriteScope")}</p>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-medium">Claude Code</p>
            <CodeBlock code={claudeCode} language="bash" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium">{t("integrations.apiView.cursorWindsurfAndClientsThatTake")}</p>
            <CodeBlock code={cursor} language="json" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium">Claude Desktop (claude_desktop_config.json)</p>
            <CodeBlock code={desktop} language="json" />
          </div>
        </div>
      </div>
    </Section>
  );
}

function ApiDocs({ origin }: { origin: string }) {
  const { t } = useLocale();
  const base = `${origin}/api/v1`;
  const revenue = `curl -X POST ${base}/revenue \\
  -H "Authorization: Bearer $FINANCEOS_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "external_id": "order_1001",
    "amount": 1499.50,
    "amount_unit": "major",
    "currency": "BDT",
    "date": "2026-09-21",
    "customer": "Rafiq Ahmed",
    "product": "Handloom saree",
    "category": "Product sales",
    "account_id": "<account id from GET /v1/accounts>",
    "status": "posted",
    "metadata": { "channel": "website" }
  }'`;
  const expense = `curl -X POST ${base}/expenses \\
  -H "Authorization: Bearer $FINANCEOS_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "external_id": "bill_2026_09_link3",
    "amount": 150000,
    "currency": "BDT",
    "date": "2026-09-12",
    "vendor": "Link3 Technologies",
    "category": "Internet",
    "description": "September internet bill"
  }'`;
  const read = `curl "${base}/transactions?from=2026-09-01&type=income&pageSize=20" \\
  -H "Authorization: Bearer $FINANCEOS_API_KEY"

curl ${base}/summary -H "Authorization: Bearer $FINANCEOS_API_KEY"

# A key with "All my workspaces": pick one per request
curl ${base}/workspaces -H "Authorization: Bearer $FINANCEOS_API_KEY"
curl ${base}/summary -H "Authorization: Bearer $FINANCEOS_API_KEY" -H "X-Workspace-Id: personal"`;
  const response = `{
  "id": "0199…",
  "duplicate": false,
  "status": "posted",
  "transaction": { "id": "0199…", "type": "income", "amount": 149950, "currency": "BDT", "source": "api", "externalId": "order_1001", … },
  "warnings": []
}`;

  return (
    <Section title={t("integrations.apiView.publicApiV1")} hint={t("integrations.apiView.restOverHttpsWithJsonEverything")}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <CopyField label={t("integrations.apiView.baseUrl")} value={base} />
          <div className="space-y-1.5 text-xs text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.authentication")}</span> {t("integrations.apiView.sendTheKeyAs")}{" "}
              <code dir="ltr" className="font-mono">
                Authorization: Bearer ew_live_…
              </code>
              {t("integrations.apiView.readScopeForGetWriteScope")}
            </p>
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.money")}</span> {t("integrations.apiView.amountsAreIntegersInMinorUnits")}{" "}
              <code dir="ltr" className="font-mono">
                &quot;amount_unit&quot;: &quot;major&quot;
              </code>{" "}
              {t("integrations.apiView.and149950InsteadDatesAre")}{" "}
              <code dir="ltr" className="font-mono">
                YYYY-MM-DD
              </code>
              .
            </p>
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.idempotency")}</span> {t("integrations.apiView.sendingTheSame")}{" "}
              <code dir="ltr" className="font-mono">
                external_id
              </code>{" "}
              {t("integrations.apiView.or")}{" "}
              <code dir="ltr" className="font-mono">
                externalId
              </code>
              {t("integrations.apiView.againNeverCreatesASecondRecord")}{" "}
              <code dir="ltr" className="font-mono">
                duplicate: true
              </code>{" "}
              {t("integrations.apiView.andHttp200InsteadOf201")}
            </p>
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.review")}</span> {t("integrations.apiView.newRecordsAreDraftsForReview")}{" "}
              <code dir="ltr" className="font-mono">
                &quot;status&quot;: &quot;posted&quot;
              </code>{" "}
              {t("integrations.apiView.withAnAccountCategoryAndProject")}{" "}
              <code dir="ltr" className="font-mono">
                warnings
              </code>
              .
            </p>
            <p>
              <span className="font-medium text-foreground">{t("integrations.apiView.rateLimit")}</span> {t("integrations.apiView.120RequestsAMinutePerKey")}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{t("integrations.apiView.endpoint")}</th>
                <th className="hidden sm:table-cell">{t("integrations.apiView.scope")}</th>
                <th>{t("integrations.apiView.whatItDoes")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ENDPOINTS.map((endpoint) => (
                <tr key={`${endpoint.method} ${endpoint.path}`} className="align-top [&>td]:px-3 [&>td]:py-2">
                  <td className="whitespace-nowrap font-mono">
                    <span className={endpoint.method === "GET" ? "text-sky-600 dark:text-sky-400" : "text-emerald-600 dark:text-emerald-400"}>
                      {endpoint.method}
                    </span>{" "}
                    <span dir="ltr">{endpoint.path}</span>
                  </td>
                  <td className="hidden sm:table-cell">
                    <Badge variant={endpoint.scope === "write" ? "warning" : "outline"} size="sm">
                      {t(SCOPE_LABEL[endpoint.scope])}
                    </Badge>
                  </td>
                  <td className="text-muted-foreground">{t(endpoint.description)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-xs font-medium">{t("integrations.apiView.recordRevenue")}</p>
          <CodeBlock code={revenue} language="curl" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium">{t("integrations.apiView.recordAnExpenseADraftTo")}</p>
          <CodeBlock code={expense} language="curl" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium">{t("integrations.apiView.read")}</p>
          <CodeBlock code={read} language="curl" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium">{t("integrations.apiView.response201CreatedOr200With")}</p>
          <CodeBlock code={response} language="json" />
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-medium">{t("integrations.apiView.errors")}</p>
        <ul className="divide-y divide-border rounded-lg border border-border text-xs">
          {ERRORS.map(([code, meaning]) => (
            <li key={code} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:gap-3">
              <code dir="ltr" className="shrink-0 font-mono sm:w-64">
                {code}
              </code>
              <span className="text-muted-foreground">{t(meaning)}</span>
            </li>
          ))}
        </ul>
        <p className="text-[11px] text-muted-foreground">
          {t("integrations.apiView.errorsAreJson")}{" "}
          <code dir="ltr" className="font-mono">
            {"{ statusCode, error, message, issues? }"}
          </code>
          .
        </p>
      </div>
    </Section>
  );
}

function WebhookDocs({ customWebhooks }: { customWebhooks: Connection[] }) {
  const { t } = useLocale();
  const { canManage } = useApp();
  const node = `import { createHmac } from "node:crypto";

const url = process.env.FINANCEOS_WEBHOOK_URL;       // from the connection page
const secret = process.env.FINANCEOS_WEBHOOK_SECRET; // shown once, when connected

const body = JSON.stringify({
  id: "order_1001",            // your event id: sending it twice is safe
  type: "revenue",             // "transaction" | "revenue" | "expense"
  data: {
    amount: 149950,            // minor units (or "amount_unit": "major")
    currency: "BDT",
    date: "2026-09-21",
    customer: "Rafiq Ahmed",
    product: "Handloom saree",
  },
});
const timestamp = Math.floor(Date.now() / 1000).toString();
const signature = createHmac("sha256", secret).update(\`\${timestamp}.\${body}\`).digest("hex");

const response = await fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-FinanceOS-Timestamp": timestamp,
    "X-FinanceOS-Signature": \`sha256=\${signature}\`,
  },
  body, // send exactly the bytes you signed
});
console.log(response.status, await response.json()); // 200 { status: "received" | "duplicate" }`;
  const shell = `BODY='{"id":"order_1001","type":"revenue","data":{"amount":149950,"currency":"BDT","date":"2026-09-21","customer":"Rafiq Ahmed"}}'
TS=$(date +%s)
SIG=$(printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$FINANCEOS_WEBHOOK_SECRET" -hex | sed 's/^.* //')

curl -X POST "$FINANCEOS_WEBHOOK_URL" \\
  -H "Content-Type: application/json" \\
  -H "X-FinanceOS-Timestamp: $TS" \\
  -H "X-FinanceOS-Signature: sha256=$SIG" \\
  --data "$BODY"`;
  const payload = `{
  "id": "evt_or_order_id",          // idempotency key (required)
  "type": "transaction" | "revenue" | "expense",
  "data": {
    "amount": 149950,               // number, > 0
    "amount_unit": "minor",         // or "major" (1499.50)
    "currency": "BDT",
    "date": "YYYY-MM-DD",
    "occurred_at": "2026-09-21T10:15:00+06:00",  // optional
    "description": "…", "category": "Product sales", "project": "Website",
    "reference": "INV-1001", "external_id": "…",  // external_id defaults to id
    "metadata": { },                // up to 8 KB
    // revenue: "customer", "product", "source"
    // expense: "vendor"
    // transaction: "type" (expense, income, refund, transfer, …), "direction", "counterparty"
  }
}`;
  return (
    <Section title={t("integrations.apiView.customWebhooks")} hint={t("integrations.apiView.pushEventsFromYourOwnApp")}>
      <div id="webhooks" className="grid scroll-mt-16 gap-4 lg:grid-cols-2">
        <div className="space-y-3 text-xs text-muted-foreground">
          <p>
            {t("integrations.apiView.createA")} <span className="font-medium text-foreground">{t("integrations.apiView.customWebhook")}</span>{" "}
            {t("integrations.apiView.connectionToGetAPrivateUrl")}{" "}
            <code dir="ltr" className="font-mono">
              id
            </code>
            {t("integrations.apiView.andImportedThroughTheSameRules")}
          </p>
          <div className="space-y-1">
            <p className="font-medium text-foreground">{t("integrations.apiView.signature")}</p>
            <p>
              <code dir="ltr" className="font-mono">
                X-FinanceOS-Timestamp
              </code>
              {t("integrations.apiView.theCurrentUnixTimeInSeconds")}
            </p>
            <p>
              <code dir="ltr" className="font-mono">
                X-FinanceOS-Signature
              </code>
              :{" "}
              <code dir="ltr" className="font-mono">
                sha256=
              </code>{" "}
              {t("integrations.apiView.followedByTheHexHmacSha256")}{" "}
              <code dir="ltr" className="font-mono">
                {"<timestamp>.<raw body>"}
              </code>{" "}
              {t("integrations.apiView.theTimestampADotThenThe")}
            </p>
            <p>{t("integrations.apiView.signingTheTimestampStopsReplaysRequests")}</p>
          </div>
          <div className="space-y-1">
            <p className="font-medium text-foreground">{t("integrations.apiView.responses")}</p>
            <p>
              <code dir="ltr" className="font-mono">
                200 {'{ status: "received" }'}
              </code>{" "}
              {t("integrations.apiView.acceptedAndQueued")}{" "}
              <code dir="ltr" className="font-mono">
                200 {'{ status: "duplicate" }'}
              </code>{" "}
              {t("integrations.apiView.thisIdWasAlreadyReceived")}{" "}
              <code dir="ltr" className="font-mono">
                401
              </code>{" "}
              {t("integrations.apiView.badOrStaleSignatureRecordedOn")}{" "}
              <code dir="ltr" className="font-mono">
                400 invalid_event
              </code>{" "}
              {t("integrations.apiView.theBodyDoesNotMatchThe")}{" "}
              <code dir="ltr" className="font-mono">
                429
              </code>{" "}
              {t("integrations.apiView.slowDown")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {customWebhooks.map((connection) => (
              <Button key={connection.id} size="xs" variant="outline" render={<Link href={`/integrations/${connection.id}`} />}>
                <Webhook className="size-3.5" /> {connection.name}
              </Button>
            ))}
            {canManage && (
              <Button size="xs" render={<Link href="/integrations?connect=generic_webhook" />}>
                <Plus className="size-3.5" /> {t("integrations.apiView.newCustomWebhook")}
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium">{t("integrations.apiView.eventBody")}</p>
          <CodeBlock code={payload} language="json" />
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-xs font-medium">Node.js</p>
          <CodeBlock code={node} language="js" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium">{t("integrations.apiView.shellCurlOpenssl")}</p>
          <CodeBlock code={shell} language="sh" />
        </div>
      </div>
    </Section>
  );
}
