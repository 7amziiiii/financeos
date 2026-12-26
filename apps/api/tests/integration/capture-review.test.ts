import { deflateSync } from "node:zlib";
import { addDays, today } from "@financeos/core";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { WorkspaceContext } from "../../src/common/context.js";
import { db } from "../../src/db/index.js";
import { commitmentOccurrences, commitments, inboxItems, subscriptions, transactions, workspaceMembers } from "../../src/db/schema/index.js";
import { CaptureService } from "../../src/modules/ai/capture/capture.service.js";
import { AiInboxService } from "../../src/modules/ai/inbox/ai-inbox.service.js";
import { AccountsService } from "../../src/modules/ledger/accounts.service.js";
import { aiApp, closeAiApp } from "../fixtures/ai/app.js";
import { extracted, extraction, FakeProvider, ok, png } from "../fixtures/ai/fake-provider.js";
import { createUser, resetDatabase, type TestUser } from "./harness.js";

const provider = new FakeProvider();
let app: Awaited<ReturnType<typeof aiApp>>;
let service: CaptureService;
let inbox: AiInboxService;
let user: TestUser;
let ctx: WorkspaceContext;
let wallet: string;
const day = today("Asia/Dhaka");
const yesterday = addDays(day, -1);

beforeAll(async () => {
  app = await aiApp(provider);
  service = app.service(CaptureService);
  inbox = app.service(AiInboxService);
});
afterAll(() => closeAiApp(app));

beforeEach(async () => {
  await resetDatabase();
  provider.reset();
  user = await createUser("Nusrat Jahan");
  ctx = user.personal;
  wallet = (
    await app.service(AccountsService).create(ctx, {
      name: "bKash",
      kind: "mobile_wallet",
      provider: "bkash",
      currency: "BDT",
      openingBalance: 5_000_000,
      openingDate: addDays(day, -60),
    })
  ).id;
});

const note = (text: string) => service.createFromText(ctx, { text, kind: "text" });

describe("a note the parser cannot read completely", () => {
  const texts = ["paid 500 for lunch and 200 for taxi", "paid 50 for lunch 3 days ago", "paid 50 for lunch last Friday", "paid 50 tk for lunch on 20 Dec"];

  it("goes to the model", async () => {
    provider.onExtract = () => ok(extraction([extracted({ amount: 500, date: day }), extracted({ amount: 200, date: day })]));
    for (const text of texts) {
      const view = await note(text);
      expect([text, view.capture.method, view.drafts.length]).toEqual([text, "ai", 2]);
    }
    expect(provider.count("extract")).toBe(texts.length);
  });

  it("says what was not read when there is no model", async () => {
    provider.available = false;
    const amounts = await note(texts[0] as string);
    expect(amounts.drafts).toHaveLength(1);
    expect(amounts.capture.notes).toContain("The note has another number. If it is a second payment, add it too.");
    for (const text of texts.slice(1)) {
      const view = await note(text);
      expect(view.capture.notes).toContain("The note mentions a day that could not be read; today was used. Check the date.");
      expect(view.capture.notes).not.toContain("The note has no date; today was assumed.");
    }
  });
});

describe("a subscription whose row is left out", () => {
  const history = (order: "netflix-first" | "groceries-first") => () => {
    const netflix = extracted({ amount: 1200, currency: "BDT", date: yesterday, merchant: "Netflix", paymentMethod: "bkash", reference: "NFX9981234" });
    const groceries = extracted({ amount: 230, currency: "BDT", date: yesterday, merchant: "Shwapno", paymentMethod: "bkash", reference: "SHW7712345" });
    return ok(
      extraction(order === "netflix-first" ? [netflix, groceries] : [groceries, netflix], {
        isSubscription: true,
        provider: "Netflix",
        plan: "Standard",
        billingCycle: "monthly",
        purchaseDate: yesterday,
        renewalDate: addDays(yesterday, 30),
        autoRenew: "yes",
        transactionIndex: order === "netflix-first" ? 0 : 1,
        confidence: 0.9,
      }),
    );
  };
  const captureBoth = async () => {
    const view = await service.createFromUpload(ctx, { buffer: await png(), filename: "history.png", contentType: "image/png" });
    const idOf = (merchant: string) => view.drafts.find((d) => d.transaction.merchant === merchant)?.transaction.id as string;
    return { id: view.capture.id, groceries: idOf("Shwapno"), netflix: idOf("Netflix") };
  };
  const item = (id: string, amount: number, merchant: string) => ({
    id,
    type: "expense" as const,
    accountId: wallet,
    amount,
    currency: "BDT",
    date: yesterday,
    merchant,
  });
  const linked = (transactionId: string) => db.select().from(commitmentOccurrences).where(eq(commitmentOccurrences.transactionId, transactionId));

  it.each([true, false])("is not created or suggested with the other payment as its purchase (automatic: %s)", async (automatic) => {
    provider.onExtract = history("netflix-first");
    const own = { ...ctx, settings: { ...ctx.settings, autoCreateDetectedSubscriptions: automatic } };
    const both = await captureBoth();
    const result = await service.confirm(own, both.id, { transactions: [item(both.groceries, 23_000, "Shwapno")] });
    expect(result.subscription.status).toBe("none");
    expect(await db.select().from(subscriptions).where(eq(subscriptions.workspaceId, ctx.workspaceId))).toHaveLength(0);
    expect(await db.select().from(inboxItems).where(eq(inboxItems.workspaceId, ctx.workspaceId))).toHaveLength(0);
    expect(await linked(both.groceries)).toHaveLength(0);
  });

  it("is tracked without a purchase when the person asks for it anyway", async () => {
    provider.onExtract = history("netflix-first");
    const both = await captureBoth();
    const result = await service.confirm(ctx, both.id, {
      transactions: [item(both.groceries, 23_000, "Shwapno")],
      subscription: { provider: "Netflix", billingCycle: "monthly", nextRenewalDate: addDays(yesterday, 30), renewalAmount: 120_000 },
    });
    expect(result.subscription.status).toBe("created");
    const [commitment] = await db.select().from(commitments).where(eq(commitments.workspaceId, ctx.workspaceId));
    expect(commitment).toMatchObject({ amount: 120_000, accountId: null });
    expect(await linked(both.groceries)).toHaveLength(0);
  });

  it("does not take the other payment when an earlier suggestion is tracked from the AI Inbox", async () => {
    provider.onExtract = history("groceries-first");
    const both = await captureBoth();
    await service.followUp(both.id);
    await service.confirm(ctx, both.id, { transactions: [item(both.groceries, 23_000, "Shwapno")] });
    const [suggestion] = await db.select().from(inboxItems).where(eq(inboxItems.workspaceId, ctx.workspaceId));
    // What the app stored before: the groceries as the purchase.
    await db
      .update(inboxItems)
      .set({ data: { ...suggestion?.data, purchaseTransactionId: both.groceries } })
      .where(eq(inboxItems.id, suggestion?.id as string));
    const tracked = await inbox.track(ctx, suggestion?.id as string, { kind: "subscription", amount: 120_000 });
    expect(tracked.purchaseTransactionId).toBeNull();
    expect(await linked(both.groceries)).toHaveLength(0);
  });

  it("still links the right payment when both are confirmed", async () => {
    provider.onExtract = history("groceries-first");
    const both = await captureBoth();
    await service.confirm(ctx, both.id, { transactions: [item(both.groceries, 23_000, "Shwapno"), item(both.netflix, 120_000, "Netflix")] });
    const [suggestion] = await db.select().from(inboxItems).where(eq(inboxItems.workspaceId, ctx.workspaceId));
    const tracked = await inbox.track(ctx, suggestion?.id as string, { kind: "subscription" });
    expect(tracked.purchaseTransactionId).toBe(both.netflix);
  });
});

/** A PDF of blank pages; `compressed` keeps the page objects in an object stream, as most programs do. */
function pdf(pages: number, compressed = false): Buffer {
  const kids = Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(" ");
  const tree = `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`;
  const page = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>";
  if (!compressed) {
    const objects = [`2 0 obj\n${tree}\nendobj`, ...Array.from({ length: pages }, (_, i) => `${i + 3} 0 obj\n${page}\nendobj`)];
    return Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n${objects.join("\n")}\n%%EOF\n`, "latin1");
  }
  let offset = 0;
  const pairs = [tree, ...Array.from({ length: pages }, () => page)].map((object, i) => {
    const pair = `${i + 2} ${offset}`;
    offset += object.length + 1;
    return pair;
  });
  const head = `${pairs.join(" ")} `;
  const data = deflateSync(Buffer.from(`${head}${tree} ${Array.from({ length: pages }, () => page).join(" ")}`, "latin1"));
  return Buffer.concat([
    Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /ObjStm /N ${pages + 1} /First ${head.length} /Filter /FlateDecode /Length ${data.length} >>\nstream\n`, "latin1"),
    data,
    Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1"),
  ]);
}
const uploadPdf = (buffer: Buffer) => service.createFromUpload(ctx, { buffer, filename: "statement.pdf", contentType: "application/pdf" }, "pdf");

describe("long PDFs", () => {
  it("never sends more than 10 pages, and says why", async () => {
    for (const file of [pdf(200), pdf(200, true)]) {
      const view = await uploadPdf(file);
      expect(view.capture).toMatchObject({
        stage: "suggested",
        method: "manual",
        fallbackReason: "The PDF has 200 pages, and at most 10 can be read at once. Upload a file with fewer pages",
      });
      // The file stays, so its details can still be entered by hand.
      expect(view.capture.fileId).toBeTruthy();
    }
    expect(provider.calls).toHaveLength(0);
  });

  it("does not send a PDF whose pages cannot be counted", async () => {
    const view = await uploadPdf(Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /ObjStm >>\nstream\nnot readable\nendstream\nendobj\n%%EOF\n", "latin1"));
    expect(view.capture.fallbackReason).toBe("The pages of this PDF could not be counted. Upload pictures of the pages you need");
    expect(provider.calls).toHaveLength(0);
  });

  it("reads a short one", async () => {
    provider.onExtract = () => ok(extraction([extracted({ amount: 120, date: yesterday })]));
    for (const file of [pdf(10), pdf(3, true)]) expect((await uploadPdf(file)).capture.method).toBe("ai");
    expect(provider.calls.map((call) => (call.input as { pageCount?: number }).pageCount)).toEqual([10, 3]);
  });
});

describe("the other workspace a capture may belong to", () => {
  it("is named only to the person who made the capture", async () => {
    provider.onExtract = () =>
      ok(extraction([extracted({ amount: 900, date: yesterday, merchant: "Figma", suggestedWorkspace: "business", confidence: { workspace: 0.9 } })]));
    const view = await service.createFromUpload(ctx, { buffer: await png(), filename: "figma.png", contentType: "image/png" });
    const named = { kind: "business" as const, confidence: 0.9, workspaceId: user.business.workspaceId, workspaceName: user.business.workspaceName };
    expect(view.drafts[0]?.suggestedWorkspace).toEqual(named);

    const [stored] = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.workspaceId, ctx.workspaceId), eq(transactions.id, view.drafts[0]?.transaction.id as string)));
    expect((stored?.metadata as { suggestedWorkspace?: unknown } | undefined)?.suggestedWorkspace).toEqual({ kind: "business", confidence: 0.9 });

    // A capture stored before this rule still carries the name.
    await db
      .update(transactions)
      .set({ metadata: { ...stored?.metadata, suggestedWorkspace: named } })
      .where(eq(transactions.id, stored?.id as string));
    const colleague = await createUser("Colleague");
    await db.insert(workspaceMembers).values({ workspaceId: ctx.workspaceId, userId: colleague.userId, role: "viewer" });
    const seen = await service.view({ ...ctx, userId: colleague.userId, role: "viewer" }, view.capture.id);
    expect(seen.drafts[0]?.suggestedWorkspace).toEqual({ kind: "business", confidence: 0.9, workspaceId: null, workspaceName: null });
  });
});
