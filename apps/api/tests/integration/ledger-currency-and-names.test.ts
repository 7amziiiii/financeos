import { today } from "@financeos/core";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { WorkspaceContext } from "../../src/common/context.js";
import { db } from "../../src/db/index.js";
import { counterparties, exchangeRates, financialAccounts, ledgerEntries } from "../../src/db/schema/index.js";
import { CaptureService } from "../../src/modules/ai/capture/capture.service.js";
import { AccountsService } from "../../src/modules/ledger/accounts.service.js";
import { CategoriesService, CounterpartiesService, ProjectsService } from "../../src/modules/ledger/catalog.service.js";
import { FxService } from "../../src/modules/ledger/fx.service.js";
import { TransactionsService } from "../../src/modules/ledger/transactions.service.js";
import { aiApp, closeAiApp } from "../fixtures/ai/app.js";
import { FakeProvider } from "../fixtures/ai/fake-provider.js";
import { asSystem, createUser, resetDatabase, type TestUser } from "./harness.js";

const provider = new FakeProvider();
let app: Awaited<ReturnType<typeof aiApp>>;
let transactions: TransactionsService;
let accounts: AccountsService;
let categories: CategoriesService;
let projects: ProjectsService;
let contacts: CounterpartiesService;
let fx: FxService;
let captures: CaptureService;
let user: TestUser;
let bdt: string;

beforeAll(async () => {
  app = await aiApp(provider);
  transactions = app.service(TransactionsService);
  accounts = app.service(AccountsService);
  categories = app.service(CategoriesService);
  projects = app.service(ProjectsService);
  contacts = app.service(CounterpartiesService);
  fx = app.service(FxService);
  captures = app.service(CaptureService);
});
afterAll(() => closeAiApp(app));

const account = async (name: string, currency: string, ctx: WorkspaceContext = user.personal) =>
  (await accounts.create(ctx, { name, kind: "bank", currency, openingBalance: 0, openingDate: "2026-09-01" })).id;
const expense = (accountId: string, amount: number, currency: string) => ({ type: "expense" as const, accountId, amount, currency, date: "2026-09-12" });
const entriesOf = (id: string) => db.select().from(ledgerEntries).where(eq(ledgerEntries.transactionId, id));
/** The same workspace after its owner moved it to another base currency. */
const inBase = (baseCurrency: string): WorkspaceContext => ({ ...user.personal, baseCurrency });

beforeEach(async () => {
  await resetDatabase();
  provider.reset();
  user = await createUser("Ledger User");
  bdt = await account("BDT bank", "BDT");
});

describe("editing after the base currency changed", () => {
  it("keeps the booked base amount when no money field changes, even with no rate saved", async () => {
    const usd = await account("USD bank", "USD");
    const { transaction: local } = await transactions.create(user.personal, expense(bdt, 100_000, "BDT"));
    const { transaction: foreign } = await transactions.create(user.personal, { ...expense(usd, 10_000, "USD"), fxRate: "110" });
    const category = await categories.resolveName(user.personal, "Groceries", "expense");

    for (const [row, baseAmount] of [
      [local, 100_000],
      [foreign, 1_100_000],
    ] as const) {
      const quick = await transactions.update(inBase("ILS"), row.id, { categoryId: category?.id });
      expect(quick).toMatchObject({ categoryId: category?.id, baseAmount, baseCurrency: "BDT", fxRate: row.fxRate });
      // The web form sends every field, changed or not.
      const form = await transactions.update(inBase("ILS"), row.id, {
        ...expense(row.accountId as string, row.amount, row.currency),
        accountAmount: null,
        toAccountAmount: null,
        notes: "Same money",
      });
      expect(form).toMatchObject({ notes: "Same money", baseAmount, baseCurrency: "BDT", fxRate: row.fxRate });
      expect(await entriesOf(row.id)).toMatchObject([{ baseAmount: -baseAmount }]);
    }
  });

  it("looks the rate up again when the amount changes or a draft is confirmed", async () => {
    const { transaction: posted } = await transactions.create(user.personal, expense(bdt, 100_000, "BDT"));
    const { transaction: draft } = await transactions.create(user.personal, { ...expense(bdt, 100_000, "BDT"), status: "draft" });
    const ctx = inBase("ILS");
    await expect(transactions.confirm(ctx, draft.id)).rejects.toThrow(/BDT→ILS exchange rate/);
    await fx.upsert(ctx, { fromCurrency: "BDT", toCurrency: "ILS", rate: "0.03", date: "2026-09-01" });
    expect(await transactions.confirm(ctx, draft.id)).toMatchObject({ status: "posted", baseAmount: 3_000, baseCurrency: "ILS" });
    expect(await entriesOf(draft.id)).toMatchObject([{ amount: -100_000, baseAmount: -3_000 }]);
    expect(await transactions.update(ctx, posted.id, { amount: 200_000 })).toMatchObject({ baseAmount: 6_000, baseCurrency: "ILS" });
  });
});

describe("changing an account's currency", () => {
  it("converts waiting drafts again instead of posting the old currency's amount", async () => {
    const wrong = await account("Opened as USD", "USD");
    const usd = await account("USD bank", "USD");
    const { transaction: draft } = await transactions.create(user.personal, { ...expense(wrong, 10_000, "USD"), status: "draft" });
    const { transaction: transfer } = await transactions.create(user.personal, {
      ...expense(usd, 10_000, "USD"),
      type: "transfer",
      toAccountId: wrong,
      status: "draft",
    });
    const other = await transactions.create(user.personal, { ...expense(usd, 5_000, "USD"), status: "draft" });

    await accounts.update(user.personal, wrong, { currency: "BDT" });
    expect(await transactions.confirm(user.personal, draft.id)).toMatchObject({ accountAmount: 1_220_000 });
    expect(await transactions.confirm(user.personal, transfer.id)).toMatchObject({ accountAmount: 10_000, toAccountAmount: 1_220_000 });
    expect(await transactions.get(user.personal, other.transaction.id)).toMatchObject({ accountAmount: 5_000 });
  });
});

describe("foreign amounts with no exchange rate", () => {
  it("saves the draft and asks for the rate only when it is posted", async () => {
    const ils = await account("ILS bank", "ILS");
    const { transaction } = await transactions.create(user.personal, { ...expense(ils, 2_000, "USD"), status: "draft" });
    expect(transaction).toMatchObject({ status: "draft", accountAmount: null });
    const { transaction: transfer } = await transactions.create(user.personal, {
      ...expense(bdt, 2_000, "BDT"),
      type: "transfer",
      toAccountId: ils,
      status: "draft",
    });
    expect(transfer).toMatchObject({ accountAmount: 2_000, toAccountAmount: null });

    await expect(transactions.confirm(user.personal, transaction.id)).rejects.toThrow(/USD→ILS exchange rate/);
    await expect(transactions.confirm(user.personal, transfer.id)).rejects.toThrow(/BDT→ILS exchange rate/);
    await expect(transactions.create(user.personal, expense(ils, 2_000, "USD"))).rejects.toThrow(/exchange rate/);
    expect(await transactions.confirm(user.personal, transaction.id, { accountAmount: 7_400 })).toMatchObject({ status: "posted", accountAmount: 7_400 });
  });

  it("keeps a capture's draft in a workspace with no rates at all", async () => {
    await db.delete(exchangeRates).where(eq(exchangeRates.workspaceId, user.personal.workspaceId));
    await db.update(financialAccounts).set({ status: "archived" }).where(eq(financialAccounts.id, bdt));
    await db.update(financialAccounts).set({ currency: "ILS" }).where(eq(financialAccounts.workspaceId, user.personal.workspaceId));
    provider.available = false;
    const view = await captures.createFromText(inBase("ILS"), { text: "Paid $20 cash at Star Kabab today", kind: "text" });
    expect(view.capture).toMatchObject({ stage: "suggested" });
    expect(view.drafts[0]?.transaction).toMatchObject({ status: "draft", amount: 2_000, currency: "USD" });
    expect(await transactions.get(user.personal, view.drafts[0]?.transaction.id as string)).toMatchObject({ accountAmount: null, baseAmount: null });
  });
});

describe("the review threshold on edits", () => {
  const withThreshold = () => ({ ...user.personal, settings: { ...user.personal.settings, reviewThreshold: 500_000 } });

  it("holds an amount an API client raises past the threshold", async () => {
    const api = asSystem(withThreshold(), "api");
    const { transaction } = await transactions.create(api, expense(bdt, 10_000, "BDT"));
    expect(transaction.status).toBe("posted");
    const raised = await transactions.update(api, transaction.id, { amount: 10_000_000 });
    expect(raised).toMatchObject({ status: "pending", amount: 10_000_000, reviewReason: "Above your review threshold", postedAt: null });
    expect(await entriesOf(transaction.id)).toHaveLength(0);
    // Nor can the client post what is waiting for a person.
    expect(await transactions.confirm(api, transaction.id)).toMatchObject({ status: "pending" });
    expect(await transactions.confirm(withThreshold(), transaction.id)).toMatchObject({ status: "posted", reviewReason: null });
    expect(await entriesOf(transaction.id)).toMatchObject([{ amount: -10_000_000 }]);
  });

  it("leaves approved large amounts, small raises and people's own edits posted", async () => {
    const person = withThreshold();
    const api = asSystem(person, "api");
    const { transaction: large } = await transactions.create(person, expense(bdt, 900_000, "BDT"));
    expect(await transactions.update(api, large.id, { notes: "Checked" })).toMatchObject({ status: "posted" });
    expect(await transactions.update(api, large.id, { amount: 800_000 })).toMatchObject({ status: "posted" });
    expect(await transactions.update(person, large.id, { amount: 1_000_000 })).toMatchObject({ status: "posted" });
    const { transaction: small } = await transactions.create(api, expense(bdt, 10_000, "BDT"));
    expect(await transactions.update(api, small.id, { amount: 20_000 })).toMatchObject({ status: "posted" });
  });
});

describe("names", () => {
  const project = (name: string) => projects.create(user.business, { name, startDate: today("Asia/Dhaka") });
  const projectNamed = async (name: string) => (await projects.resolveName(user.business, name))?.name ?? null;

  it("tells projects apart by their numbers", async () => {
    await project("Audit 2025");
    expect(await projectNamed("Audit 2026")).toBeNull();
    expect(await projectNamed("audit")).toBe("Audit 2025");
    await project("Audit 2026");
    expect(await projectNamed("Audit 2026")).toBe("Audit 2026");
    expect(await projectNamed(" audit  ٢٠٢٥ ")).toBe("Audit 2025");
    expect(await projectNamed("Audit")).toBeNull();
    await project("2027");
    expect(await projectNamed("Company")).toBeNull();
    expect(await projectNamed("2027")).toBe("2027");
  });

  it("tells categories apart by their numbers and never matches an empty name", async () => {
    const named = async (name: string) => (await categories.resolveName(user.personal, name, "expense"))?.name ?? null;
    expect(await named("5000")).toBeNull();
    expect(await named("Company")).toBeNull();
    expect(await named("groceries")).toBe("Groceries");
    expect(await named("Dining")).toBe("Food & Dining");
    expect(await named("5411 Groceries")).toBe("Groceries");
    for (const name of ["Trip 2025", "Trip 2026"]) await categories.create(user.personal, { name, kind: "expense" });
    expect(await named("Trip 2026")).toBe("Trip 2026");
    expect(await named("Trip 2027")).toBeNull();
    expect(await named("Trip")).toBeNull();
    // Short numbers survive normalizing, and a name around the number still leaves two to choose from.
    for (const name of ["Phase 1", "Phase 2", "Audit 2025 fees", "Audit 2026 fees"]) await categories.create(user.personal, { name, kind: "expense" });
    expect(await named("Phase")).toBeNull();
    expect(await named("Phase 2 materials")).toBe("Phase 2");
    expect(await named("Audit")).toBeNull();
    expect(await named("My audit 2026 fees")).toBe("Audit 2026 fees");
  });

  it("does not link a loan or a customer's refund to a shop sharing the first name", async () => {
    const from = async (merchant: string, input: Partial<Parameters<TransactionsService["create"]>[1]> = {}) =>
      (await transactions.create(user.personal, { ...expense(bdt, 1_000, "BDT"), ...input, merchant })).transaction.counterpartyId;
    const ahmed = await from("Ahmed");
    expect(await from("Ahmed Stores")).toBe(ahmed);
    expect(await from("Ahmed Stores", { type: "refund", direction: "in" })).toBe(ahmed);
    const khalil = await from("Ahmed Khalil", { type: "loan", direction: "out" });
    expect(khalil).not.toBe(ahmed);
    expect(await from("Ahmed Khalil", { type: "debt_payment", direction: "in" })).toBe(khalil);
    expect(await from("Ahmed Saleh", { type: "refund", direction: "out" })).not.toBe(ahmed);
    expect(await from("Ahmed Naser", { type: "equity", direction: "in" })).not.toBe(ahmed);
  });

  it("links people by their full name, and only shops by their first word", async () => {
    const ws = user.personal.workspaceId;
    const find = (name: string, kind?: "merchant" | "customer" | "person" | "employee") => contacts.findOrCreate(db, ws, name, kind);
    const ahmed = await find("Ahmed", "person");
    for (const kind of ["customer", "employee", "person"] as const) {
      const other = await find(`Ahmed ${kind}`, kind);
      expect(other).toMatchObject({ name: `Ahmed ${kind}`, kind });
      expect(other?.id).not.toBe(ahmed?.id);
    }
    expect((await find("Ahmed", "customer"))?.id).toBe(ahmed?.id);
    expect((await find("Ahmed Stores"))?.id).not.toBe(ahmed?.id);
    const openai = await find("OpenAI");
    expect((await find("OPENAI *CHATGPT SUBSCR"))?.id).toBe(openai?.id);
    expect((await find("Openai Khalil", "employee"))?.id).not.toBe(openai?.id);
    expect(await db.select().from(counterparties).where(eq(counterparties.workspaceId, ws))).toHaveLength(7);
  });
});
