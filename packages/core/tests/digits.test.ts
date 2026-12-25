import { describe, expect, it } from "vitest";
import { formatDay, formatMoney, formatMonth, relativeDays } from "../src/index.ts";

describe("Arabic numbers", () => {
  it("uses the same digits as the amounts", () => {
    const text = [
      formatDay("2026-01-05", "long", "ar-PS"),
      formatMonth("2026-01", "ar-PS"),
      relativeDays("2026-01-15", "2026-01-05", "ar-PS"),
      formatMoney(1050, "ILS", { locale: "ar-PS" }),
    ].join(" ");
    expect(text).not.toMatch(/[\u0660-\u0669]/);
    expect(text).toContain("2026");
  });
});
