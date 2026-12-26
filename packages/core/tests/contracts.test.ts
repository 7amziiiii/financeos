import { describe, expect, it } from "vitest";
import {
  accountUpdate,
  budgetUpdate,
  categoryUpdate,
  counterpartyUpdate,
  projectUpdate,
  ruleUpdate,
  transactionUpdate,
  workspaceUpdate,
} from "../src/contracts/ledger.ts";
import { connectionUpdate, employeeUpdate, payrollItemUpdate } from "../src/contracts/operations.ts";
import {
  assetUpdate,
  commitmentUpdate,
  goalUpdate,
  investmentUpdate,
  liabilityUpdate,
  receivableUpdate,
  subscriptionUpdate,
} from "../src/contracts/planning.ts";

/** An edit must change only what was sent: a create default filled into a partial save overwrites stored data. */
describe("update contracts", () => {
  const updates = {
    accountUpdate,
    assetUpdate,
    budgetUpdate,
    categoryUpdate,
    commitmentUpdate,
    connectionUpdate,
    counterpartyUpdate,
    employeeUpdate,
    goalUpdate,
    investmentUpdate,
    liabilityUpdate,
    payrollItemUpdate,
    projectUpdate,
    receivableUpdate,
    ruleUpdate,
    subscriptionUpdate,
    transactionUpdate,
    workspaceUpdate,
  };

  for (const [name, schema] of Object.entries(updates)) {
    it(`${name} adds nothing to an empty edit`, () => {
      expect(schema.parse({})).toEqual({});
    });
  }

  it("keeps the fields that were sent", () => {
    expect(workspaceUpdate.parse({ settings: { reminderOffsets: [7] } })).toEqual({ settings: { reminderOffsets: [7] } });
    expect(investmentUpdate.parse({ status: "closed" })).toEqual({ status: "closed" });
    expect(receivableUpdate.parse({ status: "cancelled" })).toEqual({ status: "cancelled" });
    expect(transactionUpdate.parse({ attachmentFileIds: [] })).toEqual({ attachmentFileIds: [] });
  });

  it("still validates what was sent", () => {
    expect(() => workspaceUpdate.parse({ fiscalYearStartMonth: 13 })).toThrow();
    expect(() => goalUpdate.parse({ priority: "urgent-ish" })).toThrow();
  });
});
