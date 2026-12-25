import { describe, expect, it } from "vitest";
import { anomalyArabic } from "../../src/i18n/anomaly.ar.js";
import { localizeResponse } from "../../src/i18n/response.ar.js";

describe("Arabic responses", () => {
  it("translates derived labels and stored alert text, leaving other fields alone", () => {
    const at = new Date(0);
    const out = localizeResponse({
      items: [{ title: "Rent", statusLabel: "Renewal due", frequencyLabel: "Every 2 weeks", name: "Monthly", at }],
      finding: { title: "Spike", body: "b", data: { i18n: { "ar-PS": { title: "ارتفاع" } } } },
    });
    expect(out).toMatchObject({
      items: [{ title: "Rent", statusLabel: "التجديد مستحق", frequencyLabel: "كل 2 (أسبوع)", name: "Monthly", at }],
      finding: { title: "ارتفاع", body: "b" },
    });
  });

  it("words the engine's spending alerts in Arabic", () => {
    expect(anomalyArabic("Shopping spending is 12.5% above normal")).toBe("الإنفاق على Shopping أعلى من المعتاد بنسبة 12.5%");
    expect(anomalyArabic("Food: ৳10 so far in December 2026, against a 6-month average of ৳5.")).toBe(
      "Food: ৳10 حتى الآن في كانون الأول 2026، مقابل متوسط 6 أشهر قدره ৳5.",
    );
    expect(anomalyArabic("Something else")).toBe("Something else");
  });
});
