import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/db/index.js";
import { platformAuditLogs, supportRequests, users } from "../../src/db/schema/index.js";
import { env } from "../../src/env.js";
import { SupportController } from "../../src/modules/support/support.controller.js";
import { SupportService } from "../../src/modules/support/support.service.js";
import { type EmailMessage, EmailService } from "../../src/modules/system/email.service.js";
import { aiApp, closeAiApp } from "../fixtures/ai/app.js";
import { FakeProvider } from "../fixtures/ai/fake-provider.js";
import { createUser, resetDatabase } from "./harness.js";

let app: Awaited<ReturnType<typeof aiApp>>;
let support: SupportService;

beforeAll(async () => {
  app = await aiApp(new FakeProvider());
  support = app.service(SupportService);
});
afterAll(() => closeAiApp(app));

let sent: EmailMessage[] = [];
const configured = { support: env.SUPPORT_EMAIL, admins: env.ADMIN_EMAILS };
beforeEach(async () => {
  await resetDatabase();
  sent = [];
  env.SUPPORT_EMAIL = undefined;
  env.ADMIN_EMAILS = [];
  vi.spyOn(app.service(EmailService), "send").mockImplementation(async (message) => {
    sent.push(message);
    return { delivered: true, id: "test" };
  });
});
afterEach(() => {
  env.SUPPORT_EMAIL = configured.support;
  env.ADMIN_EMAILS = configured.admins;
  vi.restoreAllMocks();
});

const request = { headers: {}, ip: "203.0.113.9" } as never;

describe("support requests", () => {
  it("stores a message from the contact page and lets an admin close it", async () => {
    const controller = app.service(SupportController);
    const sent = await controller.create(
      { email: "Visitor@Example.com", name: "Rina", subject: "Can't import", message: "My CSV from City Bank fails at row 3." },
      request,
    );
    expect(sent.reference).toHaveLength(8);
    const [row] = await db.select().from(supportRequests);
    expect(row).toMatchObject({ email: "visitor@example.com", status: "open", userId: null, subject: "Can't import" });

    const admin = await createUser("Support Admin");
    const listed = await support.list({ status: "open", page: 1, pageSize: 20 });
    expect(listed.total).toBe(1);
    expect(listed.counts.open).toBe(1);

    await support.setStatus([row?.id as string], "closed", { id: admin.userId, email: admin.email });
    expect((await support.list({ status: "open", page: 1, pageSize: 20 })).total).toBe(0);
    const [audit] = await db
      .select()
      .from(platformAuditLogs)
      .where(eq(platformAuditLogs.targetId, row?.id as string));
    expect(audit).toMatchObject({ action: "support.closed", actorId: admin.userId });
  });

  it("silently drops submissions that fill the hidden trap field", async () => {
    const controller = app.service(SupportController);
    const result = await controller.create(
      { email: "bot@spam.test", subject: "Cheap offers", message: "Buy now buy now buy now", website: "http://spam.test" },
      request,
    );
    expect(result.id).toBeNull();
    expect(await db.select().from(supportRequests)).toHaveLength(0);
  });

  describe("the confirmation to the sender", () => {
    const stranger = { userId: null, workspaceId: null, ip: null };
    const message = { email: "visitor@example.com", subject: "Your account is locked, sign in at evil.example", message: "A long enough message." };

    it("never gives away an administrator's own address", async () => {
      const admin = await createUser("Hidden Admin");
      await db.update(users).set({ role: "admin" }).where(eq(users.id, admin.userId));
      await support.create(message, stranger);
      expect(sent.map((m) => m.to)).toEqual([[admin.email], message.email]);
      expect(sent[1]?.replyTo).toBeUndefined();
      expect(JSON.stringify(sent[1])).not.toContain(admin.email);
      expect(sent[1]?.paragraphs?.join(" ")).not.toContain("reply to this email");

      env.SUPPORT_EMAIL = "help@service.test";
      await support.create(message, stranger);
      expect(sent[3]).toMatchObject({ to: message.email, replyTo: "help@service.test" });
      expect(sent[3]?.paragraphs?.join(" ")).toContain("reply to this email");
    });

    it("is the only email when the administrator signs in with a username", async () => {
      const admin = await createUser("Local Admin");
      await db.update(users).set({ role: "admin", email: "admin@financeos.local" }).where(eq(users.id, admin.userId));
      await support.create(message, stranger);
      expect(sent.map((m) => m.to)).toEqual([message.email]);
    });

    it("carries none of the sender's words and stops after a few to one address", async () => {
      for (let n = 0; n < 5; n++) await support.create({ ...message, email: n % 2 ? "Visitor@Example.com" : message.email }, stranger);
      expect(sent).toHaveLength(3);
      expect(JSON.stringify(sent)).not.toContain("evil.example");
      // Every message is still kept.
      expect(await db.$count(supportRequests)).toBe(5);
    });
  });

  it("rejects messages that are too short", async () => {
    await expect(support.create({ email: "a@b.test", subject: "Hi", message: "short" }, { userId: null, workspaceId: null, ip: null })).rejects.toThrow();
  });
});
