import { describe, expect, it } from "vitest";
import { openingToInput, parseOpening } from "./opening-balance";
import { relativeTime } from "./relative-time";

describe("opening balance", () => {
  it("survives an edit unchanged, whatever its sign", () => {
    for (const kind of ["bank", "loan", "card"] as const)
      for (const balance of [-500_050, 0, 2_500]) expect(parseOpening(openingToInput(balance, "BDT", kind), "BDT", kind)).toBe(balance);
  });

  it("stores what is owed on a card as negative", () => {
    expect(openingToInput(-10_000, "BDT", "card")).toBe("100");
    expect(parseOpening("100", "BDT", "card")).toBe(-10_000);
    expect(parseOpening("abc", "BDT", "bank")).toBeNull();
  });
});

describe("relativeTime", () => {
  it("reads the same for the whole first minute", () => {
    const at = "2026-01-01T00:00:00Z";
    const start = Date.parse(at);
    for (const locale of ["en-IN", "ar-PS"]) expect(relativeTime(at, locale, start + 40_000)).toBe(relativeTime(at, locale, start + 1_000));
    expect(relativeTime(at, "en", start + 3 * 86_400_000)).toBe("3 days ago");
  });
});
