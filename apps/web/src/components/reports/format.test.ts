import { describe, expect, it } from "vitest";
import { type MessageKey, translate } from "../../lib/i18n";
import { categoryName, costGroupLabel, payeeName, projectNote } from "../business/server-text";
import { monthTick, reportTitle } from "./format";

const ar = (key: MessageKey, vars?: Record<string, string | number>) => translate("ar-PS", key, vars);
const en = (key: MessageKey, vars?: Record<string, string | number>) => translate("en", key, vars);

describe("report labels", () => {
  it("gives every month its own axis label", () => {
    const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);
    expect(new Set(months.map((m) => monthTick(m, "ar-PS"))).size).toBe(12);
    expect(monthTick("2026-01", "en-IN")).toBe("Jan");
  });

  it("builds an Arabic title and keeps the saved English one", () => {
    const report = { kind: "monthly", title: "Monthly report · November 2026", periodStart: "2026-11-01", periodEnd: "2026-11-30" };
    expect(reportTitle(report, "en")).toBe(report.title);
    for (const kind of ["weekly", "monthly", "quarterly", "custom"]) expect(reportTitle({ ...report, kind }, "ar-PS")).not.toMatch(/[A-Za-z]/);
  });
});

describe("text the API writes", () => {
  const notes = [
    "2 receivable(s) have no exchange rate to USD and are left out.",
    "1 payable(s) have no exchange rate to BDT and are left out.",
    "3 recurring commitment(s) have no exchange rate and are left out.",
    "Budget remaining ÷ average monthly cost of the last complete months",
    "No budget is set for this project.",
    "No complete month of spending yet.",
    "No spending in the recent complete months.",
  ];

  it("translates every note and leaves English as it was", () => {
    for (const note of notes) {
      expect(projectNote(note, en)).toBe(note);
      expect(projectNote(note, ar).replace(/USD|BDT/, "")).not.toMatch(/[A-Za-z]/);
    }
    expect(projectNote("Something new", ar)).toBe("Something new");
  });

  it("translates placeholders but never a stored name", () => {
    expect(categoryName({ categoryId: null, name: "Uncategorized" }, ar)).toBe("بلا تصنيف");
    expect(categoryName({ categoryId: "c1", name: "Uncategorized" }, ar)).toBe("Uncategorized");
    expect(payeeName({ counterpartyId: null, name: "Unknown vendor" }, ar)).toBe("جهة غير معروفة");
    expect(payeeName({ counterpartyId: null, name: "Corner Shop" }, ar)).toBe("Corner Shop");
    expect(costGroupLabel("hosting", "Hosting", ar)).toBe("استضافة المواقع");
    expect(costGroupLabel("new_group", "New group", ar)).toBe("New group");
  });
});
