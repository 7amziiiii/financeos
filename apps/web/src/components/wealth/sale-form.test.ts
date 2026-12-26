import { describe, expect, it } from "vitest";
import { saleDefaults } from "./sale-form";

describe("saleDefaults", () => {
  const laptop = { currentValue: 400_000, currency: "BDT" };

  it("starts a sale at the current value, paid into an account", () => {
    expect(saleDefaults("sold", laptop)).toEqual({ amount: "4000", intoAccount: true });
  });

  it("never carries the sale price over to something disposed of", () => {
    expect(saleDefaults("disposed", laptop)).toEqual({ amount: "", intoAccount: false });
  });
});
