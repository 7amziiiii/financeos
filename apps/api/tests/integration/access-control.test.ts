import { createHmac, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { and, asc, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../../src/app.module.js";
import { auth, authMail } from "../../src/auth/auth.js";
import { contextFor, type WorkspaceContext } from "../../src/common/context.js";
import { closeDb, db } from "../../src/db/index.js";
import { apiKeys, auditLogs, notifications, sessions, users, workspaceMembers, workspaces } from "../../src/db/schema/index.js";
import { AccountService } from "../../src/modules/account/account.service.js";
import { EntitlementsService } from "../../src/modules/billing/entitlements.service.js";
import { ApiKeysService } from "../../src/modules/integrations/public-api/api-keys.service.js";
import { EmailService } from "../../src/modules/system/email.service.js";
import { provisionUser } from "../../src/modules/workspaces/provisioning.js";
import { TeamsService } from "../../src/modules/workspaces/teams.service.js";
import { resetDatabase } from "./harness.js";

// Who can still get in, and where their changes land: API keys after their
// creator lost access, a request made for a workspace that is no longer the
// open one, impersonation, sliding sessions and the last platform admin.

let app: INestApplication;
let base: string;
let keys: ApiKeysService;
let teams: TeamsService;
let account: AccountService;
let entitlements: EntitlementsService;

type Person = { id: string; name: string; email: string; cookie: string; token: string; personal: string; business: string };

async function signedCookie(userId: string, overrides: Record<string, unknown> = {}) {
  const context = await auth.$context;
  const session = await context.internalAdapter.createSession(userId, false, overrides, true);
  const signature = createHmac("sha256", context.secret).update(session.token).digest("base64");
  return { token: session.token, cookie: `${context.authCookies.sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}` };
}

async function person(name: string): Promise<Person> {
  const id = randomUUID().replace(/-/g, "");
  const email = `${id.slice(0, 10)}@example.test`;
  await db.insert(users).values({ id, name, email, emailVerified: true });
  await provisionUser({ id, email, name });
  const owned = await db
    .select({ id: workspaces.id, kind: workspaces.kind })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, id))
    .orderBy(asc(workspaces.createdAt));
  const find = (kind: string) => owned.find((w) => w.kind === kind)?.id as string;
  return { id, name, email, ...(await signedCookie(id)), personal: find("personal"), business: find("business") };
}

async function call(
  who: { cookie: string } | null,
  method: string,
  path: string,
  options: { body?: unknown; header?: string; open?: string; key?: string } = {},
): Promise<{ status: number; body: Record<string, unknown>; headers: Headers }> {
  const cookie = [who?.cookie, options.open ? `ew_ws=${options.open}` : null].filter(Boolean).join("; ");
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(options.header ? { "x-workspace-id": options.header } : {}),
      ...(options.key ? { authorization: `Bearer ${options.key}` } : {}),
      ...(options.body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : {}, headers: response.headers };
}

async function contextOf(who: Person, workspaceId: string): Promise<WorkspaceContext> {
  const [row] = await db
    .select({ workspace: workspaces, role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(and(eq(workspaceMembers.userId, who.id), eq(workspaceMembers.workspaceId, workspaceId)));
  if (!row) throw new Error("not a member");
  return contextFor(row.workspace, { userId: who.id, actorType: "user", role: row.role });
}

async function member(owner: Person, who: Person, role: "owner" | "admin" | "member" | "viewer") {
  const [row] = await db.insert(workspaceMembers).values({ workspaceId: owner.business, userId: who.id, role }).returning();
  return row?.id as string;
}

const keyStatus = async (key: string) => (await call(null, "GET", "/v1/accounts", { key })).status;
const nameOf = async (id: string) => (await db.select().from(workspaces).where(eq(workspaces.id, id)))[0]?.name;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix("api");
  await app.listen(0, "127.0.0.1");
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
  keys = app.get(ApiKeysService, { strict: false });
  teams = app.get(TeamsService, { strict: false });
  account = app.get(AccountService, { strict: false });
  entitlements = app.get(EntitlementsService, { strict: false });
});

beforeEach(async () => {
  await resetDatabase();
  vi.spyOn(app.get(EmailService, { strict: false }), "send").mockResolvedValue({ delivered: true, id: "test" });
  vi.spyOn(authMail, "send").mockResolvedValue({ delivered: true, id: "test" });
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await app?.close();
  await closeDb();
});

describe("API keys follow their creator's access", () => {
  async function adminWithKey() {
    const owner = await person("Owner");
    const admin = await person("Admin");
    const memberId = await member(owner, admin, "admin");
    const { key, apiKey } = await keys.create(await contextOf(admin, owner.business), { name: "Mine", scopes: ["read", "write"] });
    const ownKey = (await keys.create(await contextOf(owner, owner.business), { name: "Owner's", scopes: ["read"] })).key;
    expect(await keyStatus(key)).toBe(200);
    return { owner, admin, memberId, key, keyId: apiKey.id, ownKey };
  }

  it.each(["removed", "demoted", "left"] as const)("stop, and show as revoked, when that person is %s", async (how) => {
    const { owner, admin, memberId, key, keyId, ownKey } = await adminWithKey();
    const ownerCtx = await contextOf(owner, owner.business);
    if (how === "removed") await teams.removeMember(ownerCtx, memberId);
    if (how === "demoted") await teams.changeRole(ownerCtx, memberId, "viewer");
    if (how === "left") await teams.leave(await contextOf(admin, owner.business));

    expect(await keyStatus(key)).toBe(401);
    expect((await call(null, "POST", "/mcp", { key, body: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).status).toBe(401);
    expect((await keys.list(ownerCtx)).find((row) => row.id === keyId)?.status).toBe("revoked");
    const audited = await db.select().from(auditLogs).where(eq(auditLogs.action, "api_key.revoked"));
    expect(audited.map((row) => row.entityId)).toEqual([keyId]);
    // Other people's keys are untouched, and coming back does not revive the old one.
    expect(await keyStatus(ownKey)).toBe(200);
    if (how !== "demoted") await member(owner, admin, "admin");
    expect(await keyStatus(key)).toBe(401);
  });

  it("stop for someone who lost access before keys were revoked with it", async () => {
    const { memberId, key } = await adminWithKey();
    await db.delete(workspaceMembers).where(eq(workspaceMembers.id, memberId));
    expect(await keyStatus(key)).toBe(401);
  });

  it("stay stopped when someone whose key was never revoked gets a role back", async () => {
    const { owner, admin, memberId, key } = await adminWithKey();
    const ownerCtx = await contextOf(owner, owner.business);
    // As people were demoted or removed before their keys went with them.
    await db.update(workspaceMembers).set({ role: "viewer" }).where(eq(workspaceMembers.id, memberId));
    expect((await keys.list(ownerCtx)).find((row) => row.name === "Mine")?.status).toBe("revoked");
    await teams.changeRole(ownerCtx, memberId, "admin");
    expect(await keyStatus(key)).toBe(401);

    const again = await keys.create(await contextOf(admin, owner.business), { name: "Second", scopes: ["read"] });
    expect(await keyStatus(again.key)).toBe(200);
    await db.delete(workspaceMembers).where(eq(workspaceMembers.id, memberId));
    const { link } = await teams.invite(ownerCtx, { email: admin.email, role: "admin" }, owner);
    const session = { id: admin.id, name: admin.name, email: admin.email, role: "user" };
    await teams.accept(session, new URL(link).searchParams.get("token") as string);
    expect(await keyStatus(again.key)).toBe(401);
  });

  it("stay stopped when someone whose key was never revoked becomes the owner, but an admin's keep working", async () => {
    const { owner, admin, memberId, key } = await adminWithKey();
    await db.update(workspaceMembers).set({ role: "member" }).where(eq(workspaceMembers.id, memberId));
    await teams.transferOwnership(await contextOf(owner, owner.business), admin.id, owner);
    expect(await keyStatus(key)).toBe(401);

    const other = await adminWithKey();
    await teams.transferOwnership(await contextOf(other.owner, other.owner.business), other.admin.id, other.owner);
    expect(await keyStatus(other.key)).toBe(200);
  });

  it("stop while the creator is suspended, in every workspace, and work again after", async () => {
    const user = await person("Suspended");
    const { key } = await keys.create(await contextOf(user, user.business), { name: "All", scopes: ["write", "all_workspaces"] });
    expect(await keyStatus(key)).toBe(200);
    await db.update(users).set({ banned: true }).where(eq(users.id, user.id));
    expect(await keyStatus(key)).toBe(401);
    await db
      .update(users)
      .set({ banExpires: new Date(Date.now() - 1000) })
      .where(eq(users.id, user.id));
    expect(await keyStatus(key)).toBe(200);
  });

  it("stop, and show as revoked, when the creator deletes their account", async () => {
    const { owner, admin, key, keyId } = await adminWithKey();
    await account.deleteAccount({ id: admin.id, name: admin.name, email: admin.email, role: "user" }, admin.email);
    expect(await keyStatus(key)).toBe(401);
    expect((await keys.list(await contextOf(owner, owner.business))).find((row) => row.id === keyId)?.status).toBe("revoked");
    const [row] = await db.select().from(apiKeys).where(eq(apiKeys.id, keyId));
    expect(row?.createdBy).toBeNull();
  });
});

describe("a request made for one workspace never lands in another", () => {
  it("uses the workspace the page was showing, not the one another tab opened", async () => {
    const user = await person("Two Tabs");
    const before = await nameOf(user.personal);
    const saved = await call(user, "PATCH", "/workspaces/current", { body: { name: "Company" }, header: user.business, open: user.personal });
    expect(saved.status).toBe(200);
    expect(await nameOf(user.business)).toBe("Company");
    expect(await nameOf(user.personal)).toBe(before);
  });

  it("refuses when the person no longer belongs to it, instead of falling back", async () => {
    const owner = await person("Owner");
    const gone = await person("Gone");
    const before = await nameOf(gone.personal);
    for (const [method, path, body] of [
      ["PATCH", "/workspaces/current", { name: "Company" }],
      ["GET", "/accounts", undefined],
    ] as const) {
      const refused = await call(gone, method, path, { body, header: owner.business, open: owner.business });
      expect(refused.status).toBe(409);
      expect(refused.body.error).toBe("workspace_unavailable");
    }
    expect(await nameOf(gone.personal)).toBe(before);
    // Opening a page (cookie only) still lands somewhere they belong.
    expect((await call(gone, "GET", "/workspaces/current", { open: owner.business })).status).toBe(200);
  });
});

describe("a workspace always keeps an owner", () => {
  const owners = async (id: string) =>
    (
      await db
        .select()
        .from(workspaceMembers)
        .where(and(eq(workspaceMembers.workspaceId, id), eq(workspaceMembers.role, "owner")))
    ).map((row) => row.userId);

  it("when the new owner leaves during a transfer", async () => {
    const owner = await person("Owner");
    const sam = await person("Sam");
    await member(owner, sam, "member");
    const samCtx = await contextOf(sam, owner.business);
    vi.spyOn(entitlements, "assertCanCreateWorkspace").mockImplementationOnce(async () => {
      await teams.leave(samCtx);
    });
    await expect(teams.transferOwnership(await contextOf(owner, owner.business), sam.id, owner)).rejects.toMatchObject({ status: 409 });
    expect(await owners(owner.business)).toEqual([owner.id]);
  });

  it("when leaving started before the transfer finished", async () => {
    const owner = await person("Owner");
    const sam = await person("Sam");
    await member(owner, sam, "member");
    const stale = await contextOf(sam, owner.business);
    await teams.transferOwnership(await contextOf(owner, owner.business), sam.id, owner);
    await expect(teams.leave(stale)).rejects.toMatchObject({ status: 409 });
    expect(await owners(owner.business)).toEqual([sam.id]);
  });
});

describe("notifications", () => {
  it("can be marked as read by a viewer", async () => {
    const owner = await person("Owner");
    const viewer = await person("Viewer");
    await member(owner, viewer, "viewer");
    await db.insert(notifications).values({ workspaceId: owner.business, userId: viewer.id, kind: "budget", title: "Budget", dedupeKey: "budget-1" });
    const read = await call(viewer, "POST", "/notifications/read", { body: { ids: "all" }, header: owner.business });
    expect(read.status).toBe(200);
    expect((await call(viewer, "GET", "/notifications", { header: owner.business })).body.unread).toBe(0);
  });
});

describe("sessions", () => {
  it("leave the renewal to the browser, which has to receive the new cookie", async () => {
    const user = await person("Daily");
    // Two days into a 14-day session: due for renewal.
    const aged = new Date(Date.now() + 12 * 86_400_000);
    await db.update(sessions).set({ expiresAt: aged }).where(eq(sessions.token, user.token));
    expect((await call(user, "GET", "/me")).status).toBe(200);
    await call(user, "GET", "/invitations/lookup?token=unknown-token-unknown-token");
    const [untouched] = await db.select().from(sessions).where(eq(sessions.token, user.token));
    expect(untouched?.expiresAt.getTime()).toBe(aged.getTime());

    const renewed = await auth.api.getSession({ headers: new Headers({ cookie: user.cookie }), query: { disableCookieCache: true }, asResponse: true });
    expect(renewed.headers.getSetCookie().some((cookie) => cookie.includes("session_token=") && /max-age=1209600/i.test(cookie))).toBe(true);
  });
});

describe("impersonation", () => {
  it("only looks, and ends when the admin loses their role or is suspended", async () => {
    const admin = await person("Platform Admin");
    const user = await person("Customer");
    await db.update(users).set({ role: "admin" }).where(eq(users.id, admin.id));
    const as = await signedCookie(user.id, { impersonatedBy: admin.id });

    expect((await call(as, "GET", "/me")).status).toBe(200);
    for (const [method, path, body] of [
      ["DELETE", "/account", { confirmEmail: user.email }],
      ["PATCH", "/workspaces/current", { name: "Changed" }],
      ["POST", "/support", { email: user.email, subject: "Hello", message: "Written by the admin, not the customer." }],
    ] as const) {
      const refused = await call(as, method, path, { body });
      expect(refused.status).toBe(403);
      expect(refused.body.error).toBe("impersonating");
    }
    await expect(auth.api.updateUser({ body: { name: "Changed" }, headers: new Headers({ cookie: as.cookie }) })).rejects.toMatchObject({ statusCode: 403 });
    expect((await db.select().from(users).where(eq(users.id, user.id)))[0]?.name).toBe("Customer");

    await db.update(users).set({ role: "user" }).where(eq(users.id, admin.id));
    expect((await call(as, "GET", "/me")).status).toBe(401);
    await db.update(users).set({ role: "admin", banned: true }).where(eq(users.id, admin.id));
    expect((await call(as, "GET", "/me")).status).toBe(401);
    // The person's own session is not affected.
    expect((await call(user, "GET", "/me")).status).toBe(200);
  });
});

describe("the last platform admin", () => {
  it("can't delete their account while other people use the installation", async () => {
    const admin = await person("Only Admin");
    const other = await person("Other");
    await db.update(users).set({ role: "admin" }).where(eq(users.id, admin.id));
    const session = { id: admin.id, name: admin.name, email: admin.email, role: "admin" };
    await expect(account.deleteAccount(session, admin.email)).rejects.toMatchObject({ status: 409, code: "last_admin" });
    // A suspended admin can't run the service either.
    await db.update(users).set({ role: "admin", banned: true }).where(eq(users.id, other.id));
    await expect(account.deleteAccount(session, admin.email)).rejects.toMatchObject({ code: "last_admin" });
    expect(await db.select().from(workspaces)).toHaveLength(4);

    await db.update(users).set({ banned: false }).where(eq(users.id, other.id));
    await expect(account.deleteAccount(session, admin.email)).resolves.toMatchObject({ deleted: true });
  });

  it("can delete the only account there is", async () => {
    const admin = await person("Only Person");
    await db.update(users).set({ role: "admin" }).where(eq(users.id, admin.id));
    await expect(account.deleteAccount({ id: admin.id, name: admin.name, email: admin.email, role: "admin" }, admin.email)).resolves.toMatchObject({
      deleted: true,
    });
  });
});
