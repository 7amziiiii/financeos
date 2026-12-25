import { renewalAlerts } from "@financeos/core";
import { describe, expect, it } from "vitest";
import { inDaysAr, renewalCopyAr } from "../../src/i18n/renewal.js";

const TODAY = "2026-03-01";
const ctx = { name: "Netflix", amountLabel: "$12.00", incoming: false, autoPay: false, autoRenew: true, reworded: false };
const alertFor = (dueDate: string, extra = {}) =>
  renewalAlerts({ name: "Netflix", amountLabel: "$12.00", autoRenew: true, dueDate, unpaid: dueDate < TODAY, reminderOffsets: [30, 7, 3, 1], ...extra }, TODAY);

describe("Arabic renewal reminders", () => {
  it("counts days with the right noun and says after, not within", () => {
    expect([0, 1, 2, 3, 10, 11, 30, 100].map(inDaysAr)).toEqual([
      "اليوم",
      "غداً",
      "بعد يومين",
      "بعد 3 أيام",
      "بعد 10 أيام",
      "بعد 11 يومًا",
      "بعد 30 يومًا",
      "بعد 100 يوم",
    ]);
  });

  it("writes dates in Arabic", () => {
    const [alert] = alertFor("2026-03-08");
    const copy = renewalCopyAr(alert as NonNullable<typeof alert>, ctx);
    expect(copy.title).toBe("يُجدَّد Netflix بعد 7 أيام");
    expect(copy.body).not.toMatch(/Mar/);
  });

  it("counts overdue days", () => {
    const body = (due: string) => renewalCopyAr(alertFor(due)[0] as ReturnType<typeof alertFor>[number], ctx).body;
    expect(body("2026-02-28")).toContain("أمس");
    expect(body("2026-02-27")).toContain("قبل يومين");
    expect(body("2026-02-09")).toContain("قبل 20 يومًا");
  });

  it("describes the last day to cancel as a deadline", () => {
    const alert = alertFor("2026-06-01", { cancellationDeadline: "2026-03-04" }).find((a) => a.kind === "cancellation_deadline");
    const copy = renewalCopyAr(alert as NonNullable<typeof alert>, ctx);
    expect(copy.title).toBe("آخر موعد لإلغاء Netflix بعد 3 أيام");
    expect(copy.body).toContain("في موعد أقصاه");
  });
});
