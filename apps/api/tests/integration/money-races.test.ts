import { randomUUID } from "node:crypto";
import { addDays, monthKey, startOfMonth } from "@financeos/core";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayFor } from "../../src/common/context.js";
import { db } from "../../src/db/index.js";
import { files, ledgerEntries } from "../../src/db/schema/index.js";
import { AiInboxService } from "../../src/modules/ai/inbox/ai-inbox.service.js";
import { PayrollService } from "../../src/modules/business/payroll.service.js";
import { AccountsService } from "../../src/modules/ledger/accounts.service.js";
import { TransactionsService } from "../../src/modules/ledger/transactions.service.js";
import { GoalsService } from "../../src/modules/planning/goals.service.js";
import { InboxService } from "../../src/modules/system/notify.service.js";
import { AssetsService } from "../../src/modules/wealth/assets.service.js";
import { InvestmentsService } from "../../src/modules/wealth/investments.service.js";
import { LiabilitiesService } from "../../src/modules/wealth/liabilities.service.js";
import { ReceivablesService } from "../../src/modules/wealth/receivables.service.js";
import { createUser, resetDatabase, service, shutdown, type TestUser } from "./harness.js";

// Two requests at once (a double tap, two tabs, a retry) must not record the
// same money twice: each action locks its record before checking what is left.

const OPENING = 5_000_000;
let transactions: TransactionsService;
let accounts: AccountsService;
let user: TestUser;
let bank: string;
let today: string;

beforeAll(async () => {
  transactions = await service(TransactionsService);
  accounts = await service(AccountsService);
});

afterAll(shutdown);

beforeEach(async () => {
  await resetDatabase();
  user = await createUser("Race Tester");
  today = todayFor(user.personal);
  bank = (await accounts.create(user.personal, { name: "Bank", kind: "bank", currency: "BDT", openingBalance: OPENING, openingDate: "2025-01-01" })).id;
});

const balance = async (ctx = user.personal, id = bank) => (await accounts.list(ctx)).find((a) => a.id === id)?.balance;

/** Runs the same action more times at once than there are database connections; returns how many went through. */
async function together(action: () => Promise<unknown>, times = 12) {
  const results = await Promise.allSettled(Array.from({ length: times }, action));
  return results.filter((result) => result.status === "fulfilled").length;
}

describe("the same money action sent twice at once", () => {
  it("collects a receivable once", async () => {
    const receivables = await service(ReceivablesService);
    const owed = await receivables.create(user.personal, {
      kind: "invoice",
      counterpartyName: "Acme",
      title: "Website",
      amount: 100_000,
      currency: "BDT",
      issueDate: today,
    });
    expect(await together(() => receivables.pay(user.personal, owed.id, { amount: 100_000, accountId: bank, date: today }))).toBe(1);
    expect(await balance()).toBe(OPENING + 100_000);
  });

  it("pays a debt once", async () => {
    const liabilities = await service(LiabilitiesService);
    const debt = await liabilities.create(user.personal, {
      kind: "personal_debt",
      name: "Karim",
      principal: 100_000,
      currency: "BDT",
      openingOutstanding: 100_000,
    });
    expect(await together(() => liabilities.pay(user.personal, debt.id, { amount: 100_000, accountId: bank, date: today }))).toBe(1);
    expect(await balance()).toBe(OPENING - 100_000);
  });

  it("sells an asset once", async () => {
    const assets = await service(AssetsService);
    const asset = await assets.create(user.personal, { name: "Laptop", kind: "electronics", currency: "BDT", currentValue: 100_000 });
    expect(await together(() => assets.sell(user.personal, asset.id, { date: today, amount: 100_000, proceedsAccountId: bank }))).toBe(1);
    expect(await balance()).toBe(OPENING + 100_000);
  });

  it("does not release more cost basis than was invested", async () => {
    const investments = await service(InvestmentsService);
    const fund = await investments.create(user.personal, { name: "Fund", kind: "stock", currency: "BDT", openedOn: today });
    await investments.recordFlow(user.personal, fund.id, { direction: "out", amount: 100_000, accountId: bank, date: today });
    const withdraw = () =>
      investments.recordFlow(user.personal, fund.id, { direction: "in", amount: 100_000, costBasis: 100_000, accountId: bank, date: today });
    expect(await together(withdraw)).toBe(1);
    expect(await balance()).toBe(OPENING);
  });

  it("does not withdraw more than a goal holds", async () => {
    const goals = await service(GoalsService);
    const goal = await goals.create(user.personal, { kind: "savings", name: "Trip", targetAmount: 1_000_000, currency: "BDT", startingAmount: 100_000 });
    expect(await together(() => goals.addContribution(user.personal, goal.id, { amount: -100_000, date: today }))).toBe(1);
    expect((await goals.detail(user.personal, goal.id)).progress.current).toBe(0);
  });

  it("pays a salary once, also while the month's run is being posted", async () => {
    const payroll = await service(PayrollService);
    const ctx = user.business;
    const account = (await accounts.create(ctx, { name: "Company", kind: "bank", currency: "BDT", openingBalance: OPENING, openingDate: "2025-01-01" })).id;
    const employee = await payroll.createEmployee(ctx, { name: "Rahim", salary: 100_000, currency: "BDT", accountId: account });
    const period = monthKey(startOfMonth(today));
    const run = await payroll.createRun(ctx, { period, payDate: today });
    const [proof] = await db
      .insert(files)
      .values({
        workspaceId: ctx.workspaceId,
        storageKey: `test/${randomUUID()}`,
        filename: "proof.png",
        contentType: "image/png",
        size: 1,
        sha256: randomUUID(),
        kind: "attachment",
      })
      .returning();
    const pay = () => payroll.payEmployee(ctx, employee.id, { period, paidOn: today, attachmentFileIds: [proof?.id as string] });
    await Promise.allSettled([pay(), payroll.post(ctx, run.id), pay(), pay()]);
    expect(await balance(ctx, account)).toBe(OPENING - 100_000);
  });

  it("posts one reconciliation adjustment", async () => {
    const reconcile = () =>
      accounts.reconcile(user.personal, bank, { statementBalance: OPENING - 100_000, asOf: today, adjust: true }, async (amount, direction, exec) => {
        const { transaction } = await transactions.create(
          user.personal,
          { type: "adjustment", direction, accountId: bank, amount, currency: "BDT", date: today },
          { exec },
        );
        return transaction.id;
      });
    await together(reconcile);
    expect(await balance()).toBe(OPENING - 100_000);
  });

  it("never voids both sides of a duplicate", async () => {
    const inbox = await service(AiInboxService);
    const items = await service(InboxService);
    const spend = async () =>
      (await transactions.create(user.personal, { type: "expense", accountId: bank, amount: 1_000, currency: "BDT", date: today })).transaction.id;
    const pair = [await spend(), await spend()];
    const id = (await items.upsert({
      workspaceId: user.personal.workspaceId,
      kind: "duplicate",
      title: "Twice",
      data: { transactionIds: pair },
      dedupeKey: "race",
    })) as string;
    const settled = await Promise.allSettled([
      inbox.resolveDuplicate(user.personal, id, { keep: "first" }),
      inbox.resolveDuplicate(user.personal, id, { keep: "second" }),
    ]);
    expect(settled.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await balance()).toBe(OPENING - 1_000);
  });
});

describe("a transaction voided while it is being edited", () => {
  it("leaves no ledger entries on a voided transaction", async () => {
    for (let round = 0; round < 25; round++) {
      const { transaction } = await transactions.create(user.personal, {
        type: "expense",
        accountId: bank,
        amount: 1_000,
        currency: "BDT",
        date: addDays(today, -1),
      });
      await Promise.allSettled([
        transactions.update(user.personal, transaction.id, { amount: 2_000 }),
        transactions.void(user.personal, transaction.id, "Mistake"),
        transactions.update(user.personal, transaction.id, { amount: 3_000 }),
      ]);
      const after = await transactions.get(user.personal, transaction.id);
      const entries = await db.select().from(ledgerEntries).where(eq(ledgerEntries.transactionId, transaction.id));
      expect({ status: after.status, entries: entries.length }).toEqual({ status: "void", entries: 0 });
    }
    expect(await balance()).toBe(OPENING);
  });
});
