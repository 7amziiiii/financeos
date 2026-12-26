import { addDays, addMonths, monthKey } from "@financeos/core";
import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayFor, type WorkspaceContext } from "../../src/common/context.js";
import { db } from "../../src/db/index.js";
import { commitmentOccurrences, commitments, employees, files, payrollItems } from "../../src/db/schema/index.js";
import { AnalyticsService } from "../../src/modules/analytics/analytics.service.js";
import { PayrollService } from "../../src/modules/business/payroll.service.js";
import { AccountsService } from "../../src/modules/ledger/accounts.service.js";
import { ProjectsService } from "../../src/modules/ledger/catalog.service.js";
import { TransactionsService } from "../../src/modules/ledger/transactions.service.js";
import { CommitmentsService } from "../../src/modules/planning/commitments.service.js";
import { OccurrencesService } from "../../src/modules/planning/occurrences.service.js";
import { EventsService } from "../../src/modules/system/events.service.js";
import { createUser, resetDatabase, service, shutdown } from "./harness.js";

let transactions: TransactionsService;
let payroll: PayrollService;
let planning: CommitmentsService;
let ctx: WorkspaceContext;
let bank: string;
let today: string;
let period: string;

beforeAll(async () => {
  transactions = await service(TransactionsService);
  payroll = await service(PayrollService);
  planning = await service(CommitmentsService);
});

afterAll(shutdown);

beforeEach(async () => {
  await resetDatabase();
  ctx = (await createUser("Owner")).business;
  today = todayFor(ctx);
  period = monthKey(today);
  const accounts = await service(AccountsService);
  bank = (await accounts.create(ctx, { name: "Company bank", kind: "bank", currency: "BDT", openingBalance: 0, openingDate: addMonths(today, -3) })).id;
});

const proof = async () => {
  const [row] = await db
    .insert(files)
    .values({
      workspaceId: ctx.workspaceId,
      storageKey: `test/${crypto.randomUUID()}`,
      filename: "slip.png",
      contentType: "image/png",
      size: 10,
      sha256: crypto.randomUUID(),
    })
    .returning();
  return row?.id as string;
};
const pay = async (employeeId: string, input: { period?: string; paidOn?: string; amount?: number; note?: string } = {}) =>
  payroll.payEmployee(ctx, employeeId, { period, paidOn: today, attachmentFileIds: [await proof()], ...input });
const monthOf = (detail: Awaited<ReturnType<PayrollService["employeeDetail"]>>, month = period) => detail.months.find((m) => m.period === month);

describe("an employee's currency", () => {
  it("does not relabel salaries drafted or paid in the old one", async () => {
    const last = monthKey(addMonths(`${period}-01`, -1));
    const employee = await payroll.createEmployee(ctx, { name: "Rahim Uddin", salary: 5_000_000, currency: "BDT", accountId: bank });
    const paid = await payroll.createRun(ctx, { period: last, payDate: addMonths(today, -1) });
    await payroll.post(ctx, paid.id);
    const draft = await payroll.createRun(ctx, { period, payDate: today });

    const updated = await payroll.updateEmployee(ctx, employee.id, { salary: 140_000, currency: "USD" });
    expect(monthOf(updated, last)).toMatchObject({ status: "paid", amount: 5_000_000, currency: "BDT" });
    expect(monthOf(updated)).toMatchObject({ status: "unpaid", amount: 5_000_000, currency: "BDT" });
    expect((await payroll.runDetail(ctx, paid.id)).totals.byCurrency).toEqual([expect.objectContaining({ currency: "BDT", net: 5_000_000 })]);

    const edited = await payroll.updateItem(ctx, draft.id, draft.items[0]?.id as string, { deductions: 100_000 });
    expect(edited.totals).toMatchObject({ net: 4_900_000, byCurrency: [{ currency: "BDT", net: 4_900_000 }] });
    const posted = await payroll.post(ctx, draft.id);
    expect(await transactions.get(ctx, posted.items[0]?.transactionId as string)).toMatchObject({ amount: 4_900_000, currency: "BDT" });
  });

  it("pays a drafted month in the draft's currency, and a new month in the new one", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Rahim Uddin", salary: 5_000_000, currency: "BDT", accountId: bank });
    await payroll.createRun(ctx, { period, payDate: today });
    await payroll.updateEmployee(ctx, employee.id, { salary: 140_000, currency: "USD" });
    const drafted = monthOf(await pay(employee.id));
    expect(await transactions.get(ctx, drafted?.transactionId as string)).toMatchObject({ amount: 5_000_000, currency: "BDT" });
    const last = monthKey(addMonths(`${period}-01`, -1));
    const fresh = monthOf(await pay(employee.id, { period: last }), last);
    expect(fresh).toMatchObject({ amount: 140_000, currency: "USD" });
    expect(await transactions.get(ctx, fresh?.transactionId as string)).toMatchObject({ amount: 140_000, currency: "USD" });
  });

  it("is locked while older salaries carry no currency of their own", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Rahim Uddin", salary: 5_000_000, currency: "BDT", accountId: bank });
    const run = await payroll.createRun(ctx, { period, payDate: today });
    await db.update(payrollItems).set({ currency: null }).where(eq(payrollItems.runId, run.id));
    await expect(payroll.updateEmployee(ctx, employee.id, { currency: "USD" })).rejects.toMatchObject({ code: "currency_locked" });
    expect((await payroll.runDetail(ctx, run.id)).items[0]).toMatchObject({ currency: "BDT" });
    // Everything else can still change.
    expect((await payroll.updateEmployee(ctx, employee.id, { salary: 6_000_000, currency: "BDT" })).salary).toBe(6_000_000);
  });
});

describe("undoing a salary paid on its own", () => {
  it("puts the draft row back as it was edited", async () => {
    const project = (await (await service(ProjectsService)).create(ctx, { name: "Shop" })).id;
    const employee = await payroll.createEmployee(ctx, { name: "Rahim Uddin", salary: 600_000, currency: "BDT", accountId: bank });
    const run = await payroll.createRun(ctx, { period, payDate: today });
    const itemId = run.items[0]?.id as string;
    await payroll.updateItem(ctx, run.id, itemId, { deductions: 50_000, projectId: project, note: "Advance taken" });

    // The unpaid month offers what the draft says, not the full salary.
    expect(monthOf(await payroll.employeeDetail(ctx, employee.id))).toMatchObject({ status: "unpaid", amount: 550_000 });

    await pay(employee.id, { amount: 6_000_000, note: "Typo" });
    expect((await payroll.runDetail(ctx, run.id)).items[0]).toMatchObject({ net: 6_000_000 });
    await payroll.unpayEmployee(ctx, employee.id, { period });
    const restored = await payroll.runDetail(ctx, run.id);
    expect(restored.items[0]).toMatchObject({
      gross: 600_000,
      deductions: 50_000,
      net: 550_000,
      projectId: project,
      accountId: bank,
      note: "Advance taken",
      transactionId: null,
    });
    expect(restored.totals.net).toBe(550_000);
    const posted = await payroll.post(ctx, run.id);
    expect(await transactions.get(ctx, posted.items[0]?.transactionId as string)).toMatchObject({ amount: 550_000 });
  });

  it("keeps the deductions when the draft's own net is paid", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Rahim Uddin", salary: 600_000, currency: "BDT", accountId: bank });
    const run = await payroll.createRun(ctx, { period, payDate: today });
    await payroll.updateItem(ctx, run.id, run.items[0]?.id as string, { deductions: 50_000 });
    await pay(employee.id);
    expect((await payroll.runDetail(ctx, run.id)).items[0]).toMatchObject({ gross: 600_000, deductions: 50_000, net: 550_000 });
  });

  it("leaves the salary, not the mistyped amount, when nothing was drafted before", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Rahim Uddin", salary: 600_000, currency: "BDT", accountId: bank });
    await pay(employee.id, { amount: 6_000_000 });
    await payroll.unpayEmployee(ctx, employee.id, { period });
    const [run] = await payroll.listRuns(ctx);
    expect((await payroll.runDetail(ctx, run?.id as string)).items[0]).toMatchObject({ gross: 600_000, deductions: 0, net: 600_000, transactionId: null });
  });

  it("restores the draft even when its payment was voided from the transactions page and paid again", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Rahim Uddin", salary: 600_000, currency: "BDT", accountId: bank });
    const run = await payroll.createRun(ctx, { period, payDate: today });
    await payroll.updateItem(ctx, run.id, run.items[0]?.id as string, { deductions: 50_000 });
    const first = monthOf(await pay(employee.id, { amount: 6_000_000 }));
    await transactions.void(ctx, first?.transactionId as string, "Wrong");
    await pay(employee.id, { amount: 6_100_000 });
    await payroll.unpayEmployee(ctx, employee.id, { period });
    expect((await payroll.runDetail(ctx, run.id)).items[0]).toMatchObject({ gross: 600_000, deductions: 50_000, net: 550_000 });
  });
});

describe("the salary commitment", () => {
  const hire = async (fields: { name?: string } = {}) => {
    const employee = await payroll.createEmployee(ctx, {
      name: fields.name ?? "Sadia Khan",
      salary: 5_000_000,
      currency: "BDT",
      // Not today, so that an end date of today falls before the next pay day.
      payDay: today.endsWith("-20") ? 21 : 20,
      accountId: bank,
      startDate: today,
      createSalaryCommitment: true,
    });
    const commitmentId = employee.commitments[0]?.id as string;
    const due = employee.commitments[0]?.nextDueDate as string;
    return { employee, commitmentId, due, month: monthKey(due) };
  };
  const occurrencesOf = (id: string) =>
    db.select().from(commitmentOccurrences).where(eq(commitmentOccurrences.commitmentId, id)).orderBy(asc(commitmentOccurrences.dueDate));
  const dispatch = async () => (await service(EventsService)).dispatchPending();

  it("is settled by posting the run, and owed again when the run is un-posted", async () => {
    const { employee, commitmentId, due, month } = await hire();
    const run = await payroll.createRun(ctx, { period: month, payDate: today });
    await payroll.updateItem(ctx, run.id, run.items[0]?.id as string, { deductions: 500_000 });
    const posted = await payroll.post(ctx, run.id);
    expect(await occurrencesOf(commitmentId)).toEqual([
      expect.objectContaining({ dueDate: due, status: "paid", paidOn: today, paidAmount: 4_500_000, transactionId: posted.items[0]?.transactionId }),
      expect.objectContaining({ dueDate: addMonths(due, 1), status: "scheduled", amount: 5_000_000 }),
    ]);
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(addMonths(due, 1));

    await payroll.unpost(ctx, run.id);
    await dispatch();
    expect((await occurrencesOf(commitmentId))[0]).toMatchObject({ dueDate: due, status: "scheduled", transactionId: null });
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(due);
    expect(employee.commitmentId).toBe(commitmentId);
  });

  it("is settled by paying one employee, also right after an undo", async () => {
    const { employee, commitmentId, due, month } = await hire();
    await pay(employee.id, { period: month });
    await payroll.unpayEmployee(ctx, employee.id, { period: month });
    // The void has not reached Planning yet.
    const again = monthOfAny(await pay(employee.id, { period: month }), month);
    await dispatch();
    const rows = await occurrencesOf(commitmentId);
    expect(rows[0]).toMatchObject({ dueDate: due, status: "paid" });
    expect(rows[0]?.transactionId).toBe(again);
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(addMonths(due, 1));
  });

  it("is settled for the month paid, not for whichever comes first", async () => {
    const { employee, commitmentId, due } = await hire();
    await pay(employee.id, { period: monthKey(addMonths(due, 1)) });
    expect((await occurrencesOf(commitmentId)).map((o) => [o.dueDate, o.status])).toEqual([
      [due, "scheduled"],
      [addMonths(due, 1), "paid"],
    ]);
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(due);
    await pay(employee.id, { period: monthKey(due) });
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(addMonths(due, 2));

    // A month before the commitment began was never owed by it.
    await pay(employee.id, { period: monthKey(addMonths(due, -1)) });
    expect(await occurrencesOf(commitmentId)).toHaveLength(3);
  });

  it("is not forecast again once a late salary is paid", async () => {
    const { employee, commitmentId, due } = await hire();
    const late = addMonths(due, -1);
    await db.update(commitments).set({ startDate: late, nextDueDate: late }).where(eq(commitments.id, commitmentId));
    await db.update(commitmentOccurrences).set({ dueDate: late }).where(eq(commitmentOccurrences.commitmentId, commitmentId));
    const analytics = await service(AnalyticsService);
    const before = await analytics.forecast(ctx, 7);
    await pay(employee.id, { period: monthKey(late) });
    const after = await analytics.forecast(ctx, 7);
    expect(before.scheduledOut - after.scheduledOut).toBe(5_000_000);
  });

  it("never books the mistyped amount of a voided payment when the run is posted", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Sadia Khan", salary: 5_000_000, currency: "BDT", accountId: bank });
    const run = await payroll.createRun(ctx, { period, payDate: today });
    const itemId = run.items[0]?.id as string;
    await payroll.updateItem(ctx, run.id, itemId, { deductions: 500_000 });
    const typo = monthOf(await pay(employee.id, { period, amount: 60_000_000 }));
    await transactions.void(ctx, typo?.transactionId as string, "Wrong");
    const posted = await payroll.post(ctx, run.id);
    expect(await transactions.get(ctx, posted.items[0]?.transactionId as string)).toMatchObject({ amount: 4_500_000 });
  });

  it("shows the draft again as soon as its own payment is voided", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Sadia Khan", salary: 5_000_000, currency: "BDT", accountId: bank });
    const run = await payroll.createRun(ctx, { period, payDate: today });
    const typo = monthOf(await pay(employee.id, { period, amount: 60_000_000 }));
    await transactions.void(ctx, typo?.transactionId as string, "Wrong");
    await dispatch();
    const shown = await payroll.runDetail(ctx, run.id);
    expect(shown.items[0]).toMatchObject({ net: 5_000_000, transactionId: null });
    expect(shown.totals.net).toBe(5_000_000);
  });

  it("offers a posted month's own net and currency after its expense is voided", async () => {
    const employee = await payroll.createEmployee(ctx, { name: "Sadia Khan", salary: 5_000_000, currency: "BDT", accountId: bank });
    const run = await payroll.createRun(ctx, { period, payDate: today });
    await payroll.updateItem(ctx, run.id, run.items[0]?.id as string, { deductions: 500_000 });
    const posted = await payroll.post(ctx, run.id);
    await transactions.void(ctx, posted.items[0]?.transactionId as string, "Bank refused it");
    const updated = await payroll.updateEmployee(ctx, employee.id, { salary: 140_000, currency: "USD" });
    expect(monthOf(updated)).toMatchObject({ status: "unpaid", amount: 4_500_000, currency: "BDT" });
    const paid = monthOf(await pay(employee.id, { period }));
    expect(await transactions.get(ctx, paid?.transactionId as string)).toMatchObject({ amount: 4_500_000, currency: "BDT" });
  });

  it("refuses to pay again a salary already recorded from Commitments", async () => {
    const { employee, commitmentId, month } = await hire();
    const [row] = await occurrencesOf(commitmentId);
    await (await service(OccurrencesService)).markPaid(ctx, row?.id as string, { paidOn: today, accountId: bank });
    await expect(pay(employee.id, { period: month })).rejects.toMatchObject({ code: "salary_already_recorded" });
    const run = await payroll.createRun(ctx, { period: month, payDate: today });
    await expect(payroll.post(ctx, run.id)).rejects.toMatchObject({ code: "salary_already_recorded" });
    expect((await transactions.list(ctx, {})).total).toBe(1);
  });

  it("keeps the months between owed when a later one is paid first", async () => {
    const { employee, commitmentId, due } = await hire();
    await pay(employee.id, { period: monthKey(addMonths(due, 2)) });
    await pay(employee.id, { period: monthKey(due) });
    expect((await occurrencesOf(commitmentId)).map((o) => [o.dueDate, o.status])).toEqual([
      [due, "paid"],
      [addMonths(due, 1), "scheduled"],
      [addMonths(due, 2), "paid"],
    ]);
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(addMonths(due, 1));
  });

  it("does not forecast a month paid ahead", async () => {
    const { employee, due } = await hire();
    const analytics = await service(AnalyticsService);
    const before = await analytics.forecast(ctx, 90);
    await pay(employee.id, { period: monthKey(addMonths(due, 1)) });
    const after = await analytics.forecast(ctx, 90);
    expect(before.scheduledOut - after.scheduledOut).toBe(5_000_000);
  });

  it("invents no debt when a month from before the next one is paid and undone", async () => {
    const { employee, commitmentId, due } = await hire();
    const earlier = monthKey(addMonths(due, -2));
    await db
      .update(employees)
      .set({ startDate: addMonths(due, -5) })
      .where(eq(employees.id, employee.id));
    await pay(employee.id, { period: earlier });
    await payroll.unpayEmployee(ctx, employee.id, { period: earlier });
    await dispatch();
    expect((await occurrencesOf(commitmentId)).map((o) => o.dueDate)).toEqual([due]);
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(due);
  });

  it("is forecast again when someone who left with a late salary comes back", async () => {
    const { employee, commitmentId, due } = await hire();
    const late = addMonths(due, -1);
    await db.update(commitments).set({ startDate: late, nextDueDate: late }).where(eq(commitments.id, commitmentId));
    await db.update(commitmentOccurrences).set({ dueDate: late }).where(eq(commitmentOccurrences.commitmentId, commitmentId));
    await payroll.updateEmployee(ctx, employee.id, { status: "inactive" });
    await payroll.updateEmployee(ctx, employee.id, { status: "active" });
    expect(await planning.get(ctx, commitmentId)).toMatchObject({ status: "active", nextDueDate: late, endDate: null });
  });

  it("takes a pay day changed while paused", async () => {
    const { employee, commitmentId, month } = await hire();
    await planning.pause(ctx, commitmentId);
    await payroll.updateEmployee(ctx, employee.id, { payDay: 25 });
    await planning.resume(ctx, commitmentId);
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(`${month}-25`);
  });

  it("keeps a late month owed when the end date changes after a later one was paid", async () => {
    const { employee, commitmentId, due } = await hire();
    await pay(employee.id, { period: monthKey(addMonths(due, 2)) });
    await payroll.updateEmployee(ctx, employee.id, { endDate: addMonths(due, 12) });
    expect((await occurrencesOf(commitmentId)).map((o) => [o.dueDate, o.status])).toEqual([
      [due, "scheduled"],
      [addMonths(due, 1), "scheduled"],
      [addMonths(due, 2), "paid"],
    ]);
  });

  it("owes the months between again when someone leaves and returns after paying ahead", async () => {
    const { employee, commitmentId, due } = await hire();
    await pay(employee.id, { period: monthKey(addMonths(due, 2)) });
    await payroll.updateEmployee(ctx, employee.id, { status: "inactive" });
    await payroll.updateEmployee(ctx, employee.id, { status: "active" });
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(due);
    expect((await occurrencesOf(commitmentId)).map((o) => o.status)).toEqual(["scheduled", "scheduled", "paid"]);
  });

  it("still forecasts a month undone after the pay day moved", async () => {
    const { employee, due, month } = await hire();
    const analytics = await service(AnalyticsService);
    await pay(employee.id, { period: month });
    await payroll.updateEmployee(ctx, employee.id, { payDay: 25 });
    const paid = await analytics.forecast(ctx, 90);
    await payroll.unpayEmployee(ctx, employee.id, { period: month });
    await dispatch();
    const undone = await analytics.forecast(ctx, 90);
    expect(due.slice(8)).not.toBe("25");
    expect(undone.scheduledOut - paid.scheduledOut).toBe(5_000_000);
  });

  it("does not send the person to undo an expense that was only linked", async () => {
    const { employee, commitmentId, month } = await hire();
    const [row] = await occurrencesOf(commitmentId);
    const { transaction } = await transactions.create(ctx, { type: "expense", accountId: bank, amount: 5_000_000, currency: "BDT", date: today });
    await (await service(OccurrencesService)).markPaid(ctx, row?.id as string, { existingTransactionId: transaction.id, paidOn: today });
    await expect(pay(employee.id, { period: month })).rejects.toMatchObject({ message: expect.stringContaining("already in your transactions") });
  });

  it("moves the pay day when the same save lifts an end date that was before it", async () => {
    const { employee, commitmentId, due, month } = await hire();
    await payroll.updateEmployee(ctx, employee.id, { endDate: addDays(due, 2) });
    await payroll.updateEmployee(ctx, employee.id, { payDay: 25, endDate: null });
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(`${month}-25`);
  });

  it("saves a new pay day when two rows of a month would land on it", async () => {
    const { employee, commitmentId, due, month } = await hire();
    await pay(employee.id, { period: month });
    await planning.update(ctx, commitmentId, { nextDueDate: `${month}-27` });
    await payroll.updateEmployee(ctx, employee.id, { payDay: 25 });
    expect((await occurrencesOf(commitmentId)).filter((o) => o.status !== "cancelled").map((o) => o.dueDate)).toEqual([due, `${month}-25`]);
  });

  it("comes back paused when it was paused before the person left", async () => {
    const { employee, commitmentId } = await hire();
    await planning.pause(ctx, commitmentId);
    await payroll.updateEmployee(ctx, employee.id, { status: "inactive" });
    await payroll.updateEmployee(ctx, employee.id, { status: "active" });
    expect((await planning.get(ctx, commitmentId)).status).toBe("paused");
  });

  it("stays ended when the person ended it themselves", async () => {
    const { employee, commitmentId } = await hire();
    await planning.end(ctx, commitmentId);
    await payroll.updateEmployee(ctx, employee.id, { salary: 5_500_000 });
    await payroll.updateEmployee(ctx, employee.id, { status: "inactive" });
    await payroll.updateEmployee(ctx, employee.id, { status: "active" });
    expect((await planning.get(ctx, commitmentId)).status).toBe("ended");
  });

  it("is found for employees added before it was recorded on them", async () => {
    const { employee, commitmentId, due, month } = await hire();
    await db.update(employees).set({ commitmentId: null }).where(eq(employees.id, employee.id));
    await pay(employee.id, { period: month });
    expect((await occurrencesOf(commitmentId))[0]).toMatchObject({ dueDate: due, status: "paid" });
  });

  it("leaves employees without one, and other people's, alone", async () => {
    const { commitmentId, month } = await hire({ name: "Same Name" });
    const other = await payroll.createEmployee(ctx, { name: "Same Name", salary: 1_000_000, currency: "BDT", accountId: bank });
    await pay(other.id, { period: month });
    expect((await occurrencesOf(commitmentId)).map((o) => o.status)).toEqual(["scheduled"]);
  });

  it("follows the salary, the currency and the pay day", async () => {
    const { employee, commitmentId, due, month } = await hire();
    await payroll.updateEmployee(ctx, employee.id, { salary: 5_500_000 });
    expect(await planning.get(ctx, commitmentId)).toMatchObject({ amount: 5_500_000, nextDueDate: due });
    expect((await occurrencesOf(commitmentId))[0]).toMatchObject({ amount: 5_500_000 });

    await payroll.updateEmployee(ctx, employee.id, { payDay: 25 });
    expect((await planning.get(ctx, commitmentId)).nextDueDate).toBe(`${month}-25`);

    // A month already paid is not owed a second time on the new day.
    await pay(employee.id, { period: month });
    await payroll.updateEmployee(ctx, employee.id, { payDay: 28, salary: 140_000, currency: "USD" });
    const next = `${monthKey(addMonths(due, 1))}-28`;
    expect(await planning.get(ctx, commitmentId)).toMatchObject({ amount: 140_000, currency: "USD", nextDueDate: next });
    expect((await occurrencesOf(commitmentId)).map((o) => [o.dueDate, o.status, o.amount, o.currency])).toEqual([
      [`${month}-25`, "paid", 5_500_000, "BDT"],
      [next, "scheduled", 140_000, "USD"],
    ]);
  });

  it("does not change when nothing about the salary does", async () => {
    const { employee, commitmentId } = await hire();
    await planning.update(ctx, commitmentId, { amount: 4_700_000 });
    await payroll.updateEmployee(ctx, employee.id, {
      title: "Lead",
      salary: 5_000_000,
      currency: "BDT",
      payDay: employee.payDay,
      endDate: null,
      status: "active",
    });
    expect((await planning.get(ctx, commitmentId)).amount).toBe(4_700_000);
  });

  it("keeps a late salary owed when an end date is set", async () => {
    const { employee, commitmentId, due } = await hire();
    // Two months late.
    const late = addMonths(due, -2);
    await db.update(commitments).set({ startDate: late, nextDueDate: late }).where(eq(commitments.id, commitmentId));
    await db.update(commitmentOccurrences).set({ dueDate: late }).where(eq(commitmentOccurrences.commitmentId, commitmentId));
    await payroll.updateEmployee(ctx, employee.id, { startDate: late, endDate: addMonths(due, 3) });
    expect(await planning.get(ctx, commitmentId)).toMatchObject({ status: "active", nextDueDate: late, endDate: addMonths(due, 3) });
  });

  it("ends when the person leaves, and resumes when they are back", async () => {
    const { employee, commitmentId, due, month } = await hire();
    await pay(employee.id, { period: month });
    await payroll.updateEmployee(ctx, employee.id, { status: "inactive" });
    expect(await planning.get(ctx, commitmentId)).toMatchObject({ status: "ended", nextDueDate: null });
    await payroll.updateEmployee(ctx, employee.id, { status: "active" });
    expect(await planning.get(ctx, commitmentId)).toMatchObject({ status: "active", nextDueDate: addMonths(due, 1), endDate: null });

    // Someone paid before is kept as inactive when removed.
    expect(await payroll.removeEmployee(ctx, employee.id)).toEqual({ deactivated: true });
    expect(await planning.get(ctx, commitmentId)).toMatchObject({ status: "ended", nextDueDate: null });
  });

  it("ends when an end date passes before the next pay day, or when the employee is deleted", async () => {
    const { employee, commitmentId } = await hire();
    await payroll.updateEmployee(ctx, employee.id, { endDate: today });
    expect((await planning.get(ctx, commitmentId)).status).toBe("ended");

    const second = await hire({ name: "Never Paid" });
    expect(await payroll.removeEmployee(ctx, second.employee.id)).toEqual({ deleted: true });
    expect((await planning.get(ctx, second.commitmentId)).status).toBe("ended");
  });
});

function monthOfAny(detail: Awaited<ReturnType<PayrollService["employeeDetail"]>>, month: string) {
  return detail.payrollHistory.find((h) => h.period === month)?.transactionId;
}
