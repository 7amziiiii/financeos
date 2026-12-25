import { scoreDuplicate } from "@financeos/core";
import { describe, expect, it } from "vitest";
import { type Locale, type MessageKey, translate } from "../../lib/i18n";
import { countText, duplicateReason, reminderList, signedPercent } from "./wording";

const tr = (locale: Locale) => (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars);

describe("planning wording", () => {
  it("uses the plural form each count needs", () => {
    expect([1, 2, 30].map((n) => countText("days", n, tr("en"), "en"))).toEqual(["1 day", "2 days", "30 days"]);
    expect([1, 2, 7, 30, 100].map((n) => countText("days", n, tr("ar-PS"), "ar-PS"))).toEqual(["يوم واحد", "يومين", "7 أيام", "30 يومًا", "100 يوم"]);
    expect(countText("months", 12, tr("ar-PS"), "ar-PS")).toBe("12 شهرًا");
  });

  it("lists reminder days without English abbreviations in Arabic", () => {
    expect(reminderList([7, 1, 0], tr("en"), "en")).toBe("7d, 1d, on the day");
    expect(reminderList([7, 1, 0], tr("ar-PS"), "ar-PS")).not.toMatch(/[a-z]/i);
  });

  it("translates every reason the finance engine gives for a duplicate", () => {
    const base = { date: "2026-03-01", amount: 1000, currency: "BDT", merchant: "Netflix", accountId: "a" };
    const reasons = [
      base,
      { ...base, date: "2026-03-02", merchant: null },
      { ...base, date: "2026-03-04", amount: 1005 },
      { ...base, occurrenceId: "o" },
    ].flatMap((other) => scoreDuplicate(base as never, other as never).reasons);
    expect(reasons.length).toBeGreaterThan(6);
    for (const reason of [...reasons, "Similar merchant", "Same external record id"]) {
      expect(duplicateReason(reason, tr("ar-PS"), "ar-PS")).not.toMatch(/[a-z]/i);
      expect(duplicateReason(reason, tr("en"), "en")).toBe(reason);
    }
    expect(duplicateReason("Same transaction ID (TX123)", tr("ar-PS"), "ar-PS")).toContain("TX123");
  });

  it("keeps a percentage's sign before the number", () => {
    expect(signedPercent(12.5)).toBe("\u200E+12.5%");
    expect(signedPercent(-5)).toBe("\u200E−5%");
  });
});
