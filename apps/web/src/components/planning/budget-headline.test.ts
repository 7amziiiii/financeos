import { describe, expect, it } from "vitest";
import { headlineBudgets } from "./budget-headline";

const budget = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  scope: "category" as const,
  period: "monthly" as const,
  categoryId: name,
  categoryParentId: null,
  ...extra,
});
const names = (list: Array<{ name: string }>) => list.map((b) => b.name);

describe("budget headline", () => {
  it("leaves out a subcategory whose parent category also has a budget", () => {
    const groceries = budget("groceries", { categoryParentId: "food" });
    expect(names(headlineBudgets([budget("food"), groceries, budget("rent")]))).toEqual(["food", "rent"]);
    expect(names(headlineBudgets([groceries, budget("rent")]))).toEqual(["groceries", "rent"]);
    // The parent's yearly budget is not in a monthly headline, so nothing is counted twice.
    expect(names(headlineBudgets([groceries, budget("food", { period: "yearly" })]))).toEqual(["groceries"]);
  });

  it("uses the overall budget alone when there is one, a monthly one first", () => {
    const yearly = budget("year", { scope: "workspace", period: "yearly", categoryId: null });
    const monthly = budget("month", { scope: "workspace", categoryId: null });
    expect(names(headlineBudgets([budget("food"), yearly, monthly]))).toEqual(["month"]);
  });
});
