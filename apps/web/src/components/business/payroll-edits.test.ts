import { describe, expect, it } from "vitest";
import { currencyLock, itemEdits, markRow } from "./payroll-edits";

const item = { gross: 300_000, deductions: 0, currency: "ILS", projectId: null, accountId: "bank" };
const typed = { gross: "3000", deductions: "0", projectId: null, accountId: "bank" };

describe("changes typed in a payroll row", () => {
  it("sees nothing to save in an untouched row, or in cleared deductions", () => {
    expect(itemEdits(item, typed)).toMatchObject({ dirty: false, invalid: false, net: 300_000 });
    expect(itemEdits(item, { ...typed, deductions: "" }).dirty).toBe(false);
  });

  it("sees amounts, a project or an account that are not saved yet", () => {
    expect(itemEdits(item, { ...typed, deductions: "500" })).toMatchObject({ dirty: true, invalid: false, deductions: 50_000, net: 250_000 });
    expect(itemEdits(item, { ...typed, projectId: "shop" }).dirty).toBe(true);
    expect(itemEdits(item, { ...typed, accountId: null }).dirty).toBe(true);
  });

  it("counts something it cannot read as a change, never as saved", () => {
    expect(itemEdits(item, { ...typed, gross: "abc" })).toMatchObject({ dirty: true, invalid: true, net: null });
    expect(itemEdits(item, { ...typed, deductions: "4000" })).toMatchObject({ dirty: true, invalid: true, net: null });
  });

  it("keeps the rows that still hold unsaved changes", () => {
    const none: ReadonlySet<string> = new Set();
    expect(markRow(none, "a", false)).toBe(none);
    const one = markRow(none, "a", true);
    expect([...one]).toEqual(["a"]);
    expect(markRow(one, "a", true)).toBe(one);
    expect([...markRow(markRow(one, "b", true), "a", false)]).toEqual(["b"]);
  });
});

describe("the currency of an employee", () => {
  const detail = { id: "rahim", payrollHistory: [] as unknown[] };

  it("can change for a new employee, or one with no salaries yet", () => {
    expect(currencyLock(null, { data: undefined, error: null, loading: false })).toEqual({ locked: false, hasSalaries: false });
    expect(currencyLock("rahim", { data: detail, error: null, loading: false })).toEqual({ locked: false, hasSalaries: false });
  });

  it("is fixed once a salary is drafted or paid", () => {
    expect(currencyLock("rahim", { data: { ...detail, payrollHistory: [{}] }, error: null, loading: false })).toEqual({ locked: true, hasSalaries: true });
  });

  it("stays fixed while it is not known whether there are salaries", () => {
    const unknown = { locked: true, hasSalaries: false };
    expect(currencyLock("rahim", { data: undefined, error: null, loading: true })).toEqual(unknown);
    expect(currencyLock("rahim", { data: detail, error: null, loading: true })).toEqual(unknown);
    expect(currencyLock("rahim", { data: detail, error: new Error("offline"), loading: false })).toEqual(unknown);
    // Still holding the employee opened before this one.
    expect(currencyLock("sadia", { data: detail, error: null, loading: false })).toEqual(unknown);
    expect(currencyLock("sadia", { data: { ...detail, payrollHistory: [{}] }, error: null, loading: false })).toEqual(unknown);
  });
});
