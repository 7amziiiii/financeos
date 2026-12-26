import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { addDays, connectInput, today } from "@financeos/core";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { WorkspaceContext } from "../../src/common/context.js";
import { db } from "../../src/db/index.js";
import { inboxItems, integrationConnections, jobs, notifications, receivables, syncRuns, transactions, webhookEvents } from "../../src/db/schema/index.js";
import { BillingAdminService } from "../../src/modules/billing/billing-admin.service.js";
import { forgetBillingConfig } from "../../src/modules/billing/billing-config.js";
import { ConnectionsService } from "../../src/modules/integrations/connections.service.js";
import { jsonResponse } from "../../src/modules/integrations/connectors/http.js";
import { ConnectorRegistry } from "../../src/modules/integrations/connectors/registry.js";
import { SYNC_JOB, SyncService } from "../../src/modules/integrations/sync.service.js";
import { JobsService } from "../../src/modules/system/jobs.service.js";
import { NetWorthService } from "../../src/modules/wealth/net-worth.service.js";
import { ReceivablesService } from "../../src/modules/wealth/receivables.service.js";
import { enableBilling } from "../fixtures/billing.js";
import { createUser, resetDatabase, service, shutdown, type TestUser } from "./harness.js";

let connections: ConnectionsService;
let sync: SyncService;
let jobsService: JobsService;
let registry: ConnectorRegistry;
let receivablesService: ReceivablesService;
let netWorth: NetWorthService;
let billingAdmin: BillingAdminService;
let user: TestUser;

/** The user's own API, answered by each test. */
let respond: (url: URL) => unknown = () => [];
let requests: URL[] = [];
let server: Server;
let baseUrl = "";

beforeAll(async () => {
  connections = await service(ConnectionsService);
  sync = await service(SyncService);
  jobsService = await service(JobsService);
  registry = await service(ConnectorRegistry);
  receivablesService = await service(ReceivablesService);
  netWorth = await service(NetWorthService);
  billingAdmin = await service(BillingAdminService);
  server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", baseUrl);
    requests.push(url);
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(respond(url)));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((done) => server.close(done));
  await shutdown();
});

beforeEach(async () => {
  await resetDatabase();
  forgetBillingConfig();
  user = await createUser("Lina Haddad");
  respond = () => [];
  requests = [];
});

const connect = (ctx: WorkspaceContext, input: Record<string, unknown>) =>
  connections.create(ctx, connectInput.parse({ trustLevel: "trusted", syncFrequency: "manual", ...input }));

async function connectionRow(id: string) {
  const [row] = await db.select().from(integrationConnections).where(eq(integrationConnections.id, id));
  if (!row) throw new Error("missing connection");
  return row;
}

/** Runs queued jobs now, follow-ups scheduled for later included. */
async function runJobs(rounds = 1) {
  for (let i = 0; i < rounds; i++) {
    await db
      .update(jobs)
      .set({ runAt: new Date(Date.now() - 1_000) })
      .where(eq(jobs.status, "queued"));
    await jobsService.runDue(10);
  }
}

const restConfig = (endpoints: unknown[]) => ({ baseUrl, allowPrivateNetwork: true, endpoints });
const costs = (amount: string) => ({
  path: "/costs",
  entity: "expense",
  sinceParam: "updated_since",
  mapping: { externalId: "id", amount, date: "date", description: "memo" },
  defaults: { currency: "BDT" },
});

describe("records that failed to import", () => {
  const items = [
    { id: "a1", total: 120, date: "2026-09-10", memo: "Hosting" },
    { id: "a2", total: 80, date: "2026-09-11", memo: "Domain" },
  ];
  // A real incremental API: a request with updated_since gets only what changed since, which is nothing.
  const incremental = (url: URL) => (url.searchParams.get("updated_since") ? [] : url.pathname === "/costs" ? items : [{ id: "p1", name: "Shop" }]);

  it("are read again after the mapping is fixed", async () => {
    respond = incremental;
    const ctx = user.business;
    const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([costs("totl")]) });
    await runJobs();
    expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(0);

    await connections.update(ctx, connection.id, { config: { endpoints: [costs("total")] } });
    await sync.start(ctx, connection.id, "manual");
    await runJobs();
    expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(2);
  });

  it("are read again by Retry, even when some records of that run were imported", async () => {
    let fixed = false;
    respond = (url) => (url.searchParams.get("updated_since") ? [] : [items[0], { ...items[1], total: fixed ? 80 : "n/a" }]);
    const ctx = user.business;
    const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([costs("total")]) });
    await runJobs();
    const partial = (await sync.list(ctx, { page: 1, pageSize: 10 })).items[0];
    expect(partial).toMatchObject({ status: "partial", created: 1, errors: 1 });

    fixed = true;
    expect(await sync.retry(ctx, partial?.id as string)).toMatchObject({ status: "queued" });
    await runJobs();
    expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(2);
    // Later syncs are incremental again.
    requests = [];
    await sync.start(ctx, connection.id, "manual");
    await runJobs();
    expect(requests[0]?.searchParams.get("updated_since")).toBeTruthy();
  });

  it("asks an endpoint added later for its whole history", async () => {
    respond = incremental;
    const ctx = user.business;
    const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([costs("total")]) });
    await runJobs();
    const projectsEndpoint = { path: "/projects", entity: "project", sinceParam: "updated_since", mapping: { externalId: "id", name: "name" } };
    await connections.update(ctx, connection.id, { config: { endpoints: [costs("total"), projectsEndpoint] } });
    requests = [];
    await sync.start(ctx, connection.id, "manual");
    await runJobs();
    expect(requests.map((url) => [url.pathname, url.searchParams.get("updated_since")])).toEqual([
      ["/costs", null],
      ["/projects", null],
    ]);
  });

  it("does not start over when only the name or an unchanged setting is saved", async () => {
    respond = incremental;
    const ctx = user.business;
    const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([costs("total")]) });
    await runJobs();
    const before = (await connectionRow(connection.id)).syncCursor;
    expect(before).toBeTruthy();
    await connections.update(ctx, connection.id, { name: "Ops", config: { endpoints: [costs("total")] } });
    expect((await connectionRow(connection.id)).syncCursor).toEqual(before);
  });

  it("starts over when the settings change while a sync is running", async () => {
    const ctx = user.business;
    respond = () => [];
    const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([costs("totl")]) });
    await db.delete(jobs);
    const running = sync.run(connection.id, "manual", {
      http: async () => {
        await db
          .update(integrationConnections)
          .set({ config: restConfig([costs("total")]), syncCursor: null })
          .where(eq(integrationConnections.id, connection.id));
        return jsonResponse(200, []);
      },
    });
    expect(await running).toMatchObject({ status: "succeeded" });
    expect((await connectionRow(connection.id)).syncCursor).toBeNull();
  });
});

describe("long histories", () => {
  const paged = {
    path: "/costs",
    entity: "expense",
    pagination: { type: "page", pageParam: "page" },
    mapping: { externalId: "id", amount: "total", date: "date", description: "memo" },
    defaults: { currency: "BDT" },
  };
  let limit: number | undefined;
  beforeEach(() => {
    const connector = registry.require("generic_rest");
    limit = connector.maxPagesPerRun;
    connector.maxPagesPerRun = 2;
  });
  afterEach(() => {
    registry.require("generic_rest").maxPagesPerRun = limit;
  });

  it("keep going in follow-up runs until everything is read", async () => {
    respond = (url) => {
      const page = Number(url.searchParams.get("page"));
      return page <= 9 ? [{ id: `r${page}`, total: page * 10, date: "2026-09-10", memo: `Item ${page}` }] : [];
    };
    const { connection } = await connect(user.business, { provider: "generic_rest", name: "Ops API", config: restConfig([paged]) });
    await runJobs(8);
    expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(9);
    expect(await db.$count(jobs, eq(jobs.status, "queued"))).toBe(0);
  });

  describe("and Retry on an older failed run", () => {
    const since = { ...paged, sinceParam: "updated_since" };
    const misread = { ...since, mapping: { ...paged.mapping, amount: "totl" } };
    /** Nine pages in all, and nothing changed since any earlier sync. */
    const incrementalPages = (url: URL) => {
      const page = Number(url.searchParams.get("page"));
      return page <= 9 && !url.searchParams.get("updated_since") ? [{ id: `r${page}`, total: page * 10, date: "2026-09-10", memo: `Item ${page}` }] : [];
    };
    async function failedRun(connectionId: string, cursorBefore: object) {
      const [run] = await db
        .insert(syncRuns)
        .values({ workspaceId: user.business.workspaceId, connectionId, trigger: "scheduled", status: "failed", cursorBefore, finishedAt: new Date() })
        .returning();
      return run?.id as string;
    }

    it("does not skip the rest of a history that is being read from the beginning", async () => {
      respond = incrementalPages;
      const ctx = user.business;
      const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([misread]) });
      await runJobs(8);
      expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(0);
      const old = await failedRun(connection.id, { lastCompletedAt: "2026-09-01T00:00:00.000Z" });

      await connections.update(ctx, connection.id, { config: { endpoints: [since] } });
      await sync.start(ctx, connection.id, "manual");
      await runJobs(1);
      expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBeLessThan(9);
      await sync.retry(ctx, old);
      await runJobs(10);
      expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(9);
    });

    it("does not skip the rest of an earlier Retry", async () => {
      const ctx = user.business;
      const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([since]) });
      await runJobs(3);
      const first = await failedRun(connection.id, { lastCompletedAt: "2026-08-01T00:00:00.000Z" });
      const second = await failedRun(connection.id, { lastCompletedAt: "2026-09-01T00:00:00.000Z" });
      respond = (url) =>
        (url.searchParams.get("updated_since") ?? "") < "2026-09" ? incrementalPages(new URL(`${baseUrl}?page=${url.searchParams.get("page")}`)) : [];
      await sync.retry(ctx, first);
      await runJobs(1);
      await sync.retry(ctx, second);
      await runJobs(10);
      expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(9);
    });

    it("leaves later syncs working when the source no longer accepts that run's page", async () => {
      const ctx = user.business;
      const byToken = { ...since, pagination: { type: "cursor", cursorPath: "next", cursorParam: "after" }, itemsPath: "items" };
      respond = (url) => (url.searchParams.get("after") ? { error: "expired" } : { items: [] });
      const { connection } = await connect(ctx, { provider: "generic_rest", name: "Ops API", config: restConfig([byToken]) });
      await runJobs();
      const old = await failedRun(connection.id, { endpoint: 0, cursor: "expired", since: null, startedAt: "2026-09-01T00:00:00.000Z" });
      const before = (await connectionRow(connection.id)).syncCursor;
      const retried = await sync.retry(ctx, old);
      await runJobs();
      expect((await sync.get(ctx, retried.runId as string)).status).toBe("failed");
      expect((await connectionRow(connection.id)).syncCursor).toEqual(before);
      const next = await sync.start(ctx, connection.id, "manual");
      await runJobs();
      expect((await sync.get(ctx, next.runId as string)).status).toBe("succeeded");
    });
  });

  it("stop after a set number of follow-ups when the source never ends", async () => {
    respond = () => [{ id: "same", total: 10, date: "2026-09-10", memo: "Again" }];
    const { connection } = await connect(user.business, { provider: "generic_rest", name: "Ops API", config: restConfig([paged]) });
    await db.delete(jobs);
    await sync.run(connection.id, "incremental", { followUp: 199 });
    expect(await db.$count(jobs, eq(jobs.type, SYNC_JOB))).toBe(1);
    await db.delete(jobs);
    await sync.run(connection.id, "incremental", { followUp: 200 });
    expect(await db.$count(jobs, eq(jobs.type, SYNC_JOB))).toBe(0);
  });
});

describe("webhooks on a connection that also syncs", () => {
  async function setup() {
    const connected = await connect(user.business, { provider: "demo_payments", name: "Demo Payments", syncFrequency: "hourly" });
    await db.delete(jobs);
    await db.delete(syncRuns);
    const push = () => connections.sendTestWebhook(user.business, connected.connection.id);
    return { id: connected.connection.id, push };
  }

  it("does not postpone the scheduled sync or hide its errors", async () => {
    const { id, push } = await setup();
    const old = new Date(Date.now() - 2 * 3_600_000);
    await db
      .update(integrationConnections)
      .set({ status: "needs_attention", consecutiveFailures: 4, errorMessage: "Stripe rejected the API key", lastSyncedAt: old, lastSuccessAt: old })
      .where(eq(integrationConnections.id, id));
    await db.insert(inboxItems).values({
      workspaceId: user.business.workspaceId,
      kind: "integration_error",
      title: "Demo Payments needs attention",
      entityType: "integration_connection",
      entityId: id,
      dedupeKey: "integration_error:test",
    });
    const { processing } = await push();
    expect(processing).toMatchObject({ status: "processed", run: { created: 2 } });
    expect(await connectionRow(id)).toMatchObject({
      status: "needs_attention",
      consecutiveFailures: 4,
      errorMessage: "Stripe rejected the API key",
      lastSyncedAt: old,
      lastSuccessAt: old,
      recordsTotal: 2,
    });
    const [item] = await db.select().from(inboxItems).where(eq(inboxItems.dedupeKey, "integration_error:test"));
    expect(item?.status).toBe("open");
    await db.delete(jobs);
    expect(await sync.enqueueDue()).toBe(1);
  });

  it("refuses events with 402 while the plan has no connections, and takes them after an upgrade", async () => {
    const { id, push } = await setup();
    await enableBilling({ trial: { enabled: false } });
    await expect(push()).rejects.toMatchObject({ status: 402, code: "plan_limit" });
    expect(await db.$count(webhookEvents, eq(webhookEvents.connectionId, id))).toBe(0);
    await billingAdmin.setPlan(user.userId, { plan: "pro", status: "active" }, { id: user.userId, email: user.email });
    expect((await push()).delivery).toMatchObject({ status: "received" });
  });
});

describe("a plan without connections", () => {
  it("pauses syncing and refuses to reconnect, and picks up again after an upgrade", async () => {
    const ctx = user.personal;
    const { connection } = await connect(ctx, { provider: "demo_bank", name: "Bank", syncFrequency: "hourly" });
    await runJobs();
    const imported = await db.$count(transactions, eq(transactions.connectionId, connection.id));
    await db.update(integrationConnections).set({ lastSyncedAt: new Date(Date.now() - 2 * 86_400_000) });
    await enableBilling({ trial: { enabled: false } });

    await expect(sync.start(ctx, connection.id, "manual")).rejects.toMatchObject({ status: 402, details: { limit: "integrations" } });
    expect(await sync.enqueueDue()).toBe(0);
    // A job queued before the plan ended.
    const before = await connectionRow(connection.id);
    expect(await sync.run(connection.id, "scheduled")).toBeNull();
    expect(await connectionRow(connection.id)).toMatchObject({ status: "connected", consecutiveFailures: 0, syncCursor: before.syncCursor });
    expect(await db.$count(transactions, eq(transactions.connectionId, connection.id))).toBe(imported);

    // It says why, and editing or disconnecting still works.
    expect((await connections.detail(ctx, connection.id)).errorMessage).toMatch(/plan/);
    expect((await connections.list(ctx))[0]).toMatchObject({ health: "degraded", errorMessage: expect.stringMatching(/plan/) });
    expect((await connections.update(ctx, connection.id, { name: "My bank" })).connection.name).toBe("My bank");
    await expect(connections.update(ctx, connection.id, { credentials: {} })).rejects.toMatchObject({ status: 402 });
    await connections.disconnect(ctx, connection.id);
    await expect(connections.update(ctx, connection.id, { credentials: {} })).rejects.toMatchObject({ status: 402 });
    expect((await connectionRow(connection.id)).status).toBe("disconnected");

    await billingAdmin.setPlan(user.userId, { plan: "pro", status: "active" }, { id: user.userId, email: user.email });
    const back = await connections.update(ctx, connection.id, { credentials: {} });
    expect(back.connection).toMatchObject({ status: "connected", errorMessage: null });
    expect(await sync.start(ctx, connection.id, "manual")).toMatchObject({ status: "queued" });
  });
});

describe("invoices the source reports as paid", () => {
  it("count as paid everywhere, and are owed again if the source takes it back", async () => {
    const ctx = user.business;
    const day = today(ctx.timezone);
    let status = "paid";
    respond = () => [{ id: "inv-1", total: 1000, issued: addDays(day, -60), due: addDays(day, -30), who: "Acme", what: "Website", status }];
    const { connection } = await connect(ctx, {
      provider: "generic_rest",
      name: "Billing app",
      config: restConfig([
        {
          path: "/invoices",
          entity: "receivable",
          mapping: { externalId: "id", amount: "total", date: "issued", dueDate: "due", counterparty: "who", description: "what", status: "status" },
          defaults: { currency: ctx.baseCurrency },
        },
      ]),
    });
    await runJobs();
    const list = await receivablesService.list(ctx);
    expect(list.items[0]).toMatchObject({ status: "paid", remaining: 0, daysOverdue: 0, paid: 0, settledExternally: true });
    expect(list.totals).toMatchObject({ outstanding: 0, overdueCount: 0 });
    expect(await receivablesService.scanOverdue(ctx.workspaceId)).toMatchObject({ overdue: 0, notified: 0, statusesUpdated: 0 });
    expect(await db.$count(notifications, eq(notifications.kind, "receivable_overdue"))).toBe(0);
    expect((await netWorth.current(ctx)).components.receivables).toEqual([]);

    // The next sync sees nothing new.
    await sync.start(ctx, connection.id, "manual");
    await runJobs();
    expect((await sync.list(ctx, { page: 1, pageSize: 1 })).items[0]).toMatchObject({ updated: 0, duplicates: 1 });

    status = "unpaid";
    await sync.start(ctx, connection.id, "manual");
    await runJobs();
    expect((await receivablesService.list(ctx)).items[0]).toMatchObject({ status: "overdue", settledExternally: false });
    expect(await receivablesService.scanOverdue(ctx.workspaceId)).toMatchObject({ overdue: 1, notified: 1 });
    const [row] = await db
      .select()
      .from(receivables)
      .where(and(eq(receivables.workspaceId, ctx.workspaceId), sql`external_key is not null`));
    expect(row?.status).toBe("overdue");
  });
});
