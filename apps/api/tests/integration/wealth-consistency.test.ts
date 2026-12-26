import { addDays, addMonths, startOfMonth } from "@financeos/core";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayFor } from "../../src/common/context.js";
import { db } from "../../src/db/index.js";
import { commitmentOccurrences, commitments, financialAccounts } from "../../src/db/schema/index.js";
import { translateErrorMessage } from "../../src/i18n/errors.ar.js";
import { AccountsService } from "../../src/modules/ledger/accounts.service.js";
import { TransactionsService } from "../../src/modules/ledger/transactions.service.js";
import { CommitmentsService } from "../../src/modules/planning/commitments.service.js";
import { OccurrencesService } from "../../src/modules/planning/occurrences.service.js";
import { EventsService } from "../../src/modules/system/events.service.js";
import { AssetsService } from "../../src/modules/wealth/assets.service.js";
import { InvestmentsService } from "../../src/modules/wealth/investments.service.js";
import { LiabilitiesService } from "../../src/modules/wealth/liabilities.service.js";
import { NetWorthService } from "../../src/modules/wealth/net-worth.service.js";
import { createUser, resetDatabase, service, shutdown, type TestUser } from "./harness.js";

// Records that must stay in step with each other: a loan and its installment
// schedule, a holding and the money moved through it, an asset and its sale.

let transactions: TransactionsService;
let accounts: AccountsService;
let assets: AssetsService;
let investments: InvestmentsService;
let liabilities: LiabilitiesService;
let netWorth: NetWorthService;
let commitmentsService: CommitmentsService;
let occurrences: OccurrencesService;
let events: EventsService;
let user: TestUser;
let bank: string;
let today: string;
let monthStart: string;

beforeAll(async () => {
  transactions = await service(TransactionsService);
  accounts = await service(AccountsService);
  assets = await service(AssetsService);
  investments = await service(InvestmentsService);
  liabilities = await service(LiabilitiesService);
  netWorth = await service(NetWorthService);
  commitmentsService = await service(CommitmentsService);
  occurrences = await service(OccurrencesService);
  events = await service(EventsService);
});

afterAll(shutdown);

beforeEach(async () => {
  await resetDatabase();
  user = await createUser("Ayesha Rahman");
  today = todayFor(user.personal);
  monthStart = startOfMonth(today);
  bank = await openAccount("Bank", 5_000_000);
});

const openAccount = async (name: string, openingBalance: number) =>
  (await accounts.create(user.personal, { name, kind: "bank", currency: "BDT", openingBalance, openingDate: addMonths(monthStart, -4) })).id;

describe("loan installment schedules", () => {
  const loanOf = (owed: number, installment: number) =>
    liabilities.create(user.personal, {
      kind: "loan",
      name: "Car loan",
      principal: owed,
      currency: "BDT",
      openingOutstanding: owed,
      startDate: addMonths(monthStart, -2),
      accountId: bank,
      schedule: { amount: installment, frequency: "monthly", firstDueDate: today, autoPay: false },
    });
  const scheduleOf = async (id: string) => (await db.select().from(commitments).where(eq(commitments.id, id)))[0];
  const openOccurrences = (id: string) =>
    db
      .select()
      .from(commitmentOccurrences)
      .where(and(eq(commitmentOccurrences.commitmentId, id), eq(commitmentOccurrences.status, "scheduled")));

  it("ends with the installment that pays the loan off, and comes back when that payment is undone", async () => {
    const loan = await loanOf(20_000, 10_000);
    const schedule = loan.commitments[0]?.id as string;
    await occurrences.payNext(user.personal, schedule, { paidOn: today, force: true });
    await events.dispatchPending(500);
    expect((await scheduleOf(schedule))?.status).toBe("active");

    const last = await occurrences.payNext(user.personal, schedule, { paidOn: today, force: true });
    await events.dispatchPending(500);
    const settled = await liabilities.detail(user.personal, loan.id);
    expect(settled).toMatchObject({ outstanding: 0, status: "paid_off", storedStatus: "paid_off", nextDueDate: null });
    expect(await scheduleOf(schedule)).toMatchObject({ status: "ended", nextDueDate: null });
    expect(await openOccurrences(schedule)).toHaveLength(0);
    await expect(occurrences.payNext(user.personal, schedule, { paidOn: today, force: true })).rejects.toThrow(/Nothing is scheduled/);

    await occurrences.undo(user.personal, last.occurrence.id);
    await events.dispatchPending(500);
    expect((await scheduleOf(schedule))?.status).toBe("active");
    expect((await liabilities.detail(user.personal, loan.id)).outstanding).toBe(10_000);
  });

  it("never takes more than is still owed, and a smaller last installment is not a price change", async () => {
    const loan = await loanOf(15_000, 10_000);
    const schedule = loan.commitments[0]?.id as string;
    await occurrences.payNext(user.personal, schedule, { paidOn: today, force: true });
    await events.dispatchPending(500);
    await expect(occurrences.payNext(user.personal, schedule, { paidOn: today, amount: 10_000, force: true })).rejects.toMatchObject({
      code: "payment_exceeds_outstanding",
    });
    // With no amount stated, the installment is what is left.
    const last = await occurrences.payNext(user.personal, schedule, { paidOn: today, force: true });
    expect(last.transaction.amount).toBe(5_000);
    expect(last.priceChange).toBeNull();
    await events.dispatchPending(500);
    expect(await liabilities.detail(user.personal, loan.id)).toMatchObject({ outstanding: 0, status: "paid_off" });
  });

  it("ends when the loan is paid off, cancelled or written down to nothing from its own page", async () => {
    const paid = await loanOf(20_000, 10_000);
    const part = await liabilities.pay(user.personal, paid.id, { amount: 5_000, accountId: bank, date: today });
    expect(part.liability.commitments[0]?.status).toBe("active");
    const done = await liabilities.pay(user.personal, paid.id, { amount: 15_000, accountId: bank, date: today });
    expect(done.liability.commitments[0]).toMatchObject({ status: "ended", nextDueDate: null });

    const forgiven = await loanOf(20_000, 10_000);
    const cancelled = await liabilities.update(user.personal, forgiven.id, { status: "cancelled" });
    expect(cancelled.commitments[0]).toMatchObject({ status: "ended", nextDueDate: null });

    const written = await loanOf(20_000, 10_000);
    const zero = await liabilities.update(user.personal, written.id, { openingOutstanding: 0 });
    expect(zero.commitments[0]?.status).toBe("ended");
    // Any other edit leaves the schedule alone.
    const edited = await loanOf(20_000, 10_000);
    expect((await liabilities.update(user.personal, edited.id, { notes: "x" })).commitments[0]?.status).toBe("active");
  });

  it("is ended by the daily pass when a payment entered elsewhere paid the loan off", async () => {
    const loan = await loanOf(20_000, 10_000);
    await transactions.create(user.personal, {
      type: "debt_payment",
      direction: "out",
      accountId: bank,
      amount: 20_000,
      currency: "BDT",
      date: today,
      liabilityId: loan.id,
    });
    await liabilities.syncStatuses(user.personal);
    expect((await liabilities.detail(user.personal, loan.id)).commitments[0]?.status).toBe("ended");
    expect(await liabilities.syncStatuses(user.personal)).toBe(0);
  });

  it("stays ended after the loan and its payments are deleted", async () => {
    const loan = await loanOf(20_000, 10_000);
    const schedule = loan.commitments[0]?.id as string;
    await occurrences.payNext(user.personal, schedule, { paidOn: today, force: true });
    await events.dispatchPending(500);
    await liabilities.remove(user.personal, loan.id, { voidLinked: true });
    // The voided payments are announced afterwards; that must not revive it.
    await events.dispatchPending(500);
    expect(await scheduleOf(schedule)).toMatchObject({ status: "ended", nextDueDate: null, liabilityId: null });
    expect(await openOccurrences(schedule)).toHaveLength(0);
  });

  it("comes back when the payment that paid the loan off from its own page is voided", async () => {
    const loan = await loanOf(20_000, 10_000);
    const schedule = loan.commitments[0]?.id as string;
    // The installment was already late when the loan was paid off.
    const late = addDays(today, -5);
    await db.update(commitmentOccurrences).set({ dueDate: late }).where(eq(commitmentOccurrences.commitmentId, schedule));
    await db.update(commitments).set({ nextDueDate: late }).where(eq(commitments.id, schedule));
    const { principalTransactionId } = await liabilities.pay(user.personal, loan.id, { amount: 20_000, accountId: bank, date: today });
    expect((await scheduleOf(schedule))?.status).toBe("ended");

    await transactions.void(user.personal, principalTransactionId as string);
    await events.dispatchPending(500);
    expect(await liabilities.detail(user.personal, loan.id)).toMatchObject({ outstanding: 20_000, storedStatus: "active", nextDueDate: late });
    expect(await scheduleOf(schedule)).toMatchObject({ status: "active", nextDueDate: late });
    expect((await openOccurrences(schedule)).map((o) => o.dueDate)).toEqual([late]);

    // Paid off again by a payment entered elsewhere, it ends again.
    await transactions.create(user.personal, {
      type: "debt_payment",
      direction: "out",
      accountId: bank,
      amount: 20_000,
      currency: "BDT",
      date: today,
      liabilityId: loan.id,
    });
    await liabilities.syncStatuses(user.personal);
    expect((await scheduleOf(schedule))?.status).toBe("ended");
  });

  it("comes back when the payment that paid the loan off is corrected to less", async () => {
    const loan = await loanOf(20_000, 10_000);
    const schedule = loan.commitments[0]?.id as string;
    const { principalTransactionId } = await liabilities.pay(user.personal, loan.id, { amount: 20_000, accountId: bank, date: today });
    await transactions.update(user.personal, principalTransactionId as string, { amount: 2_000 });
    await events.dispatchPending(500);
    expect((await liabilities.detail(user.personal, loan.id)).outstanding).toBe(18_000);
    expect(await scheduleOf(schedule)).toMatchObject({ status: "active", nextDueDate: today });
  });

  it("comes back as it was: paused stays paused, and one the person ended stays ended", async () => {
    const paused = await loanOf(20_000, 10_000);
    const ended = await loanOf(20_000, 10_000);
    const forgiven = await loanOf(20_000, 10_000);
    const [pausedId, endedId, forgivenId] = [paused, ended, forgiven].map((loan) => loan.commitments[0]?.id as string) as [string, string, string];
    await commitmentsService.pause(user.personal, pausedId);
    await commitmentsService.end(user.personal, endedId);
    const payments: string[] = [];
    for (const loan of [paused, ended]) {
      payments.push((await liabilities.pay(user.personal, loan.id, { amount: 20_000, accountId: bank, date: today })).principalTransactionId as string);
    }
    payments.push((await liabilities.pay(user.personal, forgiven.id, { amount: 5_000, accountId: bank, date: today })).principalTransactionId as string);
    await liabilities.update(user.personal, forgiven.id, { status: "cancelled" });
    for (const id of payments) await transactions.void(user.personal, id);
    await events.dispatchPending(500);
    expect((await scheduleOf(pausedId))?.status).toBe("paused");
    expect((await scheduleOf(endedId))?.status).toBe("ended");
    expect((await scheduleOf(forgivenId))?.status).toBe("ended");
  });

  it("comes back when what is owed was set to nothing by mistake and corrected", async () => {
    const loan = await loanOf(20_000, 10_000);
    expect((await liabilities.update(user.personal, loan.id, { openingOutstanding: 0 })).commitments[0]?.status).toBe("ended");
    const fixed = await liabilities.update(user.personal, loan.id, { openingOutstanding: 20_000 });
    expect(fixed.commitments[0]).toMatchObject({ status: "active", nextDueDate: today });
  });

  it("is untouched when its loan cannot be deleted", async () => {
    const loan = await loanOf(20_000, 10_000);
    const schedule = loan.commitments[0]?.id as string;
    await liabilities.pay(user.personal, loan.id, { amount: 5_000, accountId: bank, date: today });
    await expect(liabilities.remove(user.personal, loan.id)).rejects.toThrow(/linked transaction/);
    expect((await scheduleOf(schedule))?.status).toBe("active");
    // Another schedule in the workspace is never affected.
    const rent = await commitmentsService.create(user.personal, {
      kind: "rent",
      name: "Rent",
      amount: 1,
      currency: "BDT",
      frequency: "monthly",
      startDate: today,
    });
    await liabilities.remove(user.personal, loan.id, { voidLinked: true });
    expect((await scheduleOf(rent.id))?.status).toBe("active");
  });
});

describe("a loan received into an account", () => {
  it("refuses a stated balance below what was received instead of overstating the debt", async () => {
    const input = {
      kind: "loan" as const,
      name: "Family loan",
      principal: 1_000_000,
      currency: "BDT",
      openingOutstanding: 600_000,
      receivedIntoAccountId: bank,
    };
    const refusal = await liabilities.create(user.personal, input).catch((error: Error) => error);
    expect(refusal).toMatchObject({ code: "outstanding_below_received" });
    expect(translateErrorMessage((refusal as Error).message, "ar-PS")).not.toMatch(/[a-z]{3}[a-z]* [a-z]/);
    expect((await liabilities.list(user.personal)).items).toHaveLength(0);
    expect((await accounts.list(user.personal)).find((a) => a.id === bank)?.balance).toBe(5_000_000);

    // The same debt without the money landing here keeps the stated figure.
    expect((await liabilities.create(user.personal, { ...input, receivedIntoAccountId: null })).outstanding).toBe(600_000);
    // Owing more than was received (fees) is stated as is.
    expect((await liabilities.create(user.personal, { ...input, openingOutstanding: 1_100_000 })).outstanding).toBe(1_100_000);
  });
});

describe("investments in net worth", () => {
  it("keeps net worth level when money moves in or out after the last valuation", async () => {
    const m1 = addMonths(monthStart, -1);
    const m2 = addMonths(monthStart, -2);
    const fund = await investments.create(user.personal, {
      name: "Fund",
      kind: "mutual_fund",
      currency: "BDT",
      openedOn: m2,
      openingCostBasis: 800_000,
      currentValue: 1_000_000,
      valuedAt: m2,
    });
    const before = await netWorth.history(user.personal, 3);
    expect(before.points.map((p) => p.netWorth)).toEqual([6_000_000, 6_000_000, 6_000_000]);
    expect(before.warnings).toEqual([]);

    await investments.recordFlow(user.personal, fund.id, { direction: "in", amount: 400_000, accountId: bank, date: m1 });
    const withdrawn = await netWorth.history(user.personal, 3);
    expect(withdrawn.points.map((p) => p.netWorth)).toEqual([6_000_000, 6_000_000, 6_000_000]);
    expect(withdrawn.breakdown.assets).toMatchObject({ cash: 5_400_000, investments: 600_000 });
    expect(withdrawn.warnings).toEqual([expect.objectContaining({ code: "stale_valuation", entityId: fund.id })]);
    expect(withdrawn.current.complete).toBe(true);

    await investments.recordFlow(user.personal, fund.id, { direction: "out", amount: 900_000, accountId: bank, date: monthStart });
    expect((await netWorth.current(user.personal)).netWorth).toBe(6_000_000);

    // The investment itself shows the same figure net worth counts.
    const detail = await investments.detail(user.personal, fund.id);
    expect(detail).toMatchObject({ value: 1_500_000, currentValue: 1_000_000, valuationOutdated: true });
    expect(detail.metrics).toMatchObject({ costBasis: 1_300_000, unrealizedGain: 200_000 });
    expect((await investments.list(user.personal)).totals.value).toBe(1_500_000);

    // A new valuation replaces the estimate.
    await investments.addValuation(user.personal, fund.id, { value: 1_450_000, date: today });
    const valued = await netWorth.current(user.personal);
    expect(valued.netWorth).toBe(5_950_000);
    expect(valued.warnings).toEqual([]);
  });

  it("orders a valuation and a movement on the same day by when they were recorded", async () => {
    const fund = await investments.create(user.personal, { name: "Fund", kind: "stock", currency: "BDT", currentValue: 1_000_000 });
    await investments.recordFlow(user.personal, fund.id, { direction: "in", amount: 400_000, accountId: bank, date: today });
    expect((await netWorth.current(user.personal)).netWorth).toBe(6_000_000);
    // Valued after the withdrawal: the value already leaves it out.
    await investments.addValuation(user.personal, fund.id, { value: 650_000, date: today });
    expect((await netWorth.current(user.personal)).assets.investments).toBe(650_000);
    // Recorded late, but dated before the valuation: already in it.
    await investments.recordFlow(user.personal, fund.id, { direction: "out", amount: 100_000, accountId: bank, date: addDays(today, -1) });
    expect((await netWorth.current(user.personal)).assets.investments).toBe(650_000);
  });

  it("takes a value equal to the last valuation as a new one once money has moved", async () => {
    const fund = await investments.create(user.personal, { name: "Fund", kind: "stock", currency: "BDT", currentValue: 1_000_000 });
    await investments.update(user.personal, fund.id, { currentValue: 1_000_000 });
    expect(await investments.valuations(user.personal, fund.id)).toHaveLength(1);
    await investments.recordFlow(user.personal, fund.id, { direction: "in", amount: 400_000, accountId: bank, date: today });
    const updated = await investments.update(user.personal, fund.id, { currentValue: 1_000_000 });
    expect(updated).toMatchObject({ value: 1_000_000, valuationOutdated: false });
  });

  it("counts a withdrawal above everything invested as a gain", async () => {
    const certificate = await investments.create(user.personal, { name: "Certificate", kind: "savings_certificate", currency: "BDT", openedOn: today });
    await investments.recordFlow(user.personal, certificate.id, { direction: "out", amount: 100_000, accountId: bank, date: today });
    await investments.recordFlow(user.personal, certificate.id, { direction: "in", amount: 111_000, accountId: bank, date: today });
    await investments.recordFlow(user.personal, certificate.id, { direction: "out", amount: 50_000, accountId: bank, date: today });
    expect((await investments.detail(user.personal, certificate.id)).metrics).toMatchObject({ realizedGain: 11_000, costBasis: 50_000 });
  });
});

describe("archived accounts in net worth", () => {
  it("keeps an emptied account in the months it held money", async () => {
    const old = await openAccount("Old bank", 1_000_000);
    await transactions.create(user.personal, {
      type: "transfer",
      accountId: old,
      toAccountId: bank,
      amount: 1_000_000,
      currency: "BDT",
      date: monthStart,
    });
    const before = await netWorth.history(user.personal, 3);
    expect(before.points.map((p) => p.netWorth)).toEqual([6_000_000, 6_000_000, 6_000_000]);
    await accounts.remove(user.personal, old);
    const after = await netWorth.history(user.personal, 3);
    expect(after.points.map((p) => p.netWorth)).toEqual([6_000_000, 6_000_000, 6_000_000]);
    expect(after.change).toBe(0);
    expect((await netWorth.current(user.personal)).components.accounts.map((a) => a.id)).not.toContain(old);
  });

  it("leaves out an account archived with money in it from the day it was archived", async () => {
    const old = await openAccount("Old bank", 1_000_000);
    await transactions.create(user.personal, {
      type: "transfer",
      accountId: old,
      toAccountId: bank,
      amount: 1,
      currency: "BDT",
      date: addMonths(monthStart, -3),
    });
    await accounts.remove(user.personal, old);
    await db
      .update(financialAccounts)
      .set({ updatedAt: new Date(`${addMonths(monthStart, -1)}T12:00:00Z`) })
      .where(eq(financialAccounts.id, old));
    const history = await netWorth.history(user.personal, 3);
    expect(history.points.map((p) => p.netWorth)).toEqual([6_000_000, 5_000_001, 5_000_001]);
    expect(history.change).toBe(0);
  });

  it("never counts an account's debt twice, before or after it is archived", async () => {
    const card = (
      await accounts.create(user.personal, { name: "Card", kind: "card", currency: "BDT", openingBalance: -300_000, openingDate: addMonths(monthStart, -4) })
    ).id;
    await liabilities.create(user.personal, {
      kind: "credit",
      name: "Card debt",
      principal: 300_000,
      currency: "BDT",
      openingOutstanding: 300_000,
      startDate: addMonths(monthStart, -4),
      accountId: card,
    });
    await transactions.create(user.personal, { type: "transfer", accountId: bank, toAccountId: card, amount: 300_000, currency: "BDT", date: monthStart });
    await accounts.update(user.personal, card, { status: "archived" });
    const history = await netWorth.history(user.personal, 2);
    expect(history.points[0]).toMatchObject({ netWorth: 4_700_000, liabilities: { accounts: 300_000, debts: 0 } });
  });
});

describe("undoing a sale", () => {
  const laptop = () =>
    assets.create(user.personal, {
      name: "Laptop",
      kind: "electronics",
      currency: "BDT",
      purchasePrice: 60_000,
      currentValue: 50_000,
      valuedAt: addDays(today, -10),
    });

  it("gives the asset back the value it had before it was sold or disposed of", async () => {
    for (const sale of [
      { status: "disposed" as const, amount: 0 },
      { status: "sold" as const, amount: 30_000 },
    ]) {
      const asset = await laptop();
      await assets.sell(user.personal, asset.id, { ...sale, date: today });
      const back = await assets.update(user.personal, asset.id, { status: "owned" });
      expect(back).toMatchObject({ status: "owned", soldOn: null, soldAmount: null, currentValue: 50_000, valuedAt: addDays(today, -10) });
      expect(back.valuations.map((v) => v.value)).toEqual([50_000]);
    }
    expect((await netWorth.current(user.personal)).assets.assets).toBe(100_000);
  });

  it("keeps the person's own valuations, and a value sent with the undo", async () => {
    const asset = await laptop();
    await assets.addValuation(user.personal, asset.id, { value: 30_000, date: today });
    await assets.sell(user.personal, asset.id, { status: "sold", amount: 30_000, date: today });
    const back = await assets.update(user.personal, asset.id, { status: "owned" });
    expect(back.valuations.map((v) => [v.value, v.note])).toEqual([
      [30_000, null],
      [50_000, "Initial value"],
    ]);
    await assets.sell(user.personal, asset.id, { status: "disposed", amount: 0, date: today });
    expect(await assets.update(user.personal, asset.id, { status: "owned", currentValue: 0 })).toMatchObject({ status: "owned", currentValue: 0 });
  });
});
