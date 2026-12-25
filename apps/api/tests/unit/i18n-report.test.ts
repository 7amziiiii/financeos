import { describe, expect, it } from "vitest";
import { reportFactsAr, reportTemplateAr } from "../../src/i18n/report-copy.ar.js";
import type { ReportData } from "../../src/modules/analytics/reports.service.js";

const data = {
  range: { from: "2026-11-01", to: "2026-11-30" },
  workspaceKind: "business",
  income: 1000,
  expenses: 1500,
  net: -500,
  rate: -50,
  previous: { income: 0, expenses: 1000, net: -1000 },
  categories: [{ categoryId: null, name: "Uncategorized", amount: 1500, share: 100 }],
  categoryChanges: [{ categoryId: null, name: "Uncategorized", current: 1500, previous: 1000, change: 500, href: "" }],
  topMerchants: [{ counterpartyId: null, name: "Unknown", amount: 1500 }],
  cashFlow: { opening: 0, closing: -500 },
  recurringCount: 1,
  recurringMonthly: 100,
  receivables: { outstanding: 0, overdue: 0 },
  netWorth: null,
  anomalies: [
    { title: "Spike", body: null, href: null, i18n: { "ar-PS": { title: "ارتفاع" } } },
    { title: "Rent went up", body: null, href: null, i18n: undefined },
  ],
} as unknown as ReportData;
const money = (minor: number) => `${minor < 0 ? "-" : ""}$${Math.abs(minor)}`;

describe("Arabic report copy", () => {
  it("words a loss once and keeps minus signs on the left", () => {
    const text = reportTemplateAr(data, money);
    expect(text).toContain("أي أن المصروفات أكثر من الدخل بمقدار $500.");
    expect(text).toContain("\u200E-50%");
    expect(text).toContain("وأصبح \u200E-$500");
  });

  it("uses Arabic for placeholders and flagged items, and stored text when there is no Arabic", () => {
    for (const text of [reportTemplateAr(data, money), reportFactsAr(data, money).join(" ")]) {
      expect(text).not.toMatch(/Uncategorized|Unknown|Spike/);
      expect(text).toContain("بلا تصنيف");
      expect(text).toContain("ارتفاع");
      expect(text).toContain("Rent went up");
    }
  });
});
