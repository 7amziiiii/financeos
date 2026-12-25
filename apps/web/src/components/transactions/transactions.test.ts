import { describe, expect, it } from "vitest";
import { filterValueLabel, periodName, transferLabel } from "./labels";
import { savedAmounts } from "./saved-amounts";

describe("transaction labels", () => {
  it("names every value of a combined status filter", () => {
    expect(filterValueLabel("statuses", "draft,pending", "en")).toBe("Needs review, Pending");
    expect(filterValueLabel("statuses", "draft,pending", "ar-PS")).not.toMatch(/[A-Za-z]/);
    expect(filterValueLabel("sources", "unknown", "en")).toBe("unknown");
  });

  it("falls back to the default period", () => {
    expect(periodName("nonsense", "en")).toBe("This month");
    expect(periodName("all_time", "en")).toBe("All time");
  });

  it("points the transfer arrow at the destination in both directions", () => {
    expect(transferLabel("Cash", "Bank", "en")).toBe("Cash → Bank");
    expect(transferLabel("Cash", "Bank", "ar-PS")).toBe("\u2068Cash\u2069 ← \u2068Bank\u2069");
  });
});

describe("savedAmounts", () => {
  const accounts = [
    { id: "bdt", currency: "BDT" },
    { id: "jpy", currency: "JPY" },
  ];
  const saved = { amount: 1000, currency: "USD", accountId: "bdt", toAccountId: "jpy", accountAmount: 122050, toAccountAmount: 1500 };
  const form = { amount: "10", currency: "USD", accountId: "bdt", toAccountId: "jpy" };

  it("shows saved amounts in major units of each account's currency", () => {
    expect(savedAmounts(saved, form, accounts)).toEqual({ accountAmount: "1220.5", toAccountAmount: "1500" });
  });

  it("drops them when what they were based on changes", () => {
    const none = { accountAmount: "", toAccountAmount: "" };
    expect(savedAmounts(saved, { ...form, amount: "11" }, accounts)).toEqual(none);
    expect(savedAmounts(saved, { ...form, currency: "EUR" }, accounts)).toEqual(none);
    expect(savedAmounts(saved, { ...form, accountId: "jpy" }, accounts)).toEqual(none);
    expect(savedAmounts(saved, { ...form, toAccountId: "x" }, accounts)).toEqual({ accountAmount: "1220.5", toAccountAmount: "" });
    expect(savedAmounts(null, form, accounts)).toEqual(none);
  });
});
