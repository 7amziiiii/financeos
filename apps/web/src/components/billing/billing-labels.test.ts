import { PAYMENT_STATUSES } from "@financeos/core";
import { describe, expect, it } from "vitest";
import { type MessageKey, translate } from "../../lib/i18n";
import { dateText, paymentStatusLabel, typedDigits } from "./labels";

const t = (key: MessageKey, vars?: Record<string, string | number>) => translate("ar-PS", key, vars);

describe("billing labels", () => {
  it("reads numbers typed with Arabic or Bangla digits", () => {
    expect(Number(typedDigits("٠٫٥"))).toBe(0.5);
    expect(Number(typedDigits("৫০০"))).toBe(500);
  });

  it("names every payment status in Arabic", () => {
    for (const status of PAYMENT_STATUSES) expect(paymentStatusLabel(status, t)).toMatch(/[\u0600-\u06ff]/);
  });

  it("shows the day an admin chose, whatever the viewer's timezone", () => {
    const saved = process.env.TZ;
    try {
      process.env.TZ = "Asia/Dhaka";
      expect(dateText("2026-03-31T23:59:59.000Z", "en")).toBe("31 Mar 2026");
    } finally {
      if (saved === undefined) delete process.env.TZ;
      else process.env.TZ = saved;
    }
  });
});
