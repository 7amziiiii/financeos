import { describe, expect, it } from "vitest";
import { investmentMetrics } from "../src/index.ts";

describe("investment withdrawals with no stated cost", () => {
  it("return the capital first and count the rest as gain", () => {
    const flows = [
      { direction: "out" as const, amount: 10_000_000 },
      { direction: "in" as const, amount: 11_100_000 },
    ];
    expect(investmentMetrics({ openingCostBasis: 0, flows, currentValue: null })).toMatchObject({
      realizedGain: 1_100_000,
      costBasis: 0,
      withdrawn: 11_100_000,
    });
    // Money added afterwards is counted in full.
    const again = investmentMetrics({ openingCostBasis: 0, flows: [...flows, { direction: "out", amount: 5_000_000 }], currentValue: null });
    expect(again).toMatchObject({ realizedGain: 1_100_000, costBasis: 5_000_000 });
    // Within what was invested it is still only capital coming back.
    expect(investmentMetrics({ openingCostBasis: 500, flows: [{ direction: "in", amount: 200 }], currentValue: null })).toMatchObject({
      realizedGain: 0,
      costBasis: 300,
    });
  });
});
