import { COMMITMENT_KIND_LABELS, FREQUENCY_LABELS, SUBSCRIPTION_STATUS_LABELS } from "@financeos/core";
import { StreamableFile } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { anomalyArabic } from "../../src/i18n/anomaly.ar.js";
import { arabicLabel, localizeResponse } from "../../src/i18n/response.ar.js";

describe("Arabic responses", () => {
  it("translates derived labels and stored alert text, leaving other fields alone", () => {
    const at = new Date(0);
    const out = localizeResponse({
      items: [{ title: "Rent", statusLabel: "Renewal due", frequencyLabel: "Every 2 weeks", name: "Monthly", at }],
      finding: { title: "Spike", body: "b", data: { i18n: { "ar-PS": { title: "ارتفاع" } } } },
    });
    expect(out).toMatchObject({
      items: [{ title: "Rent", statusLabel: "حان وقت التجديد", frequencyLabel: "كل أسبوعين", name: "Monthly", at }],
      finding: { title: "ارتفاع", body: "b" },
    });
  });

  it("has Arabic for every label the services derive", () => {
    const labels = [FREQUENCY_LABELS, COMMITMENT_KIND_LABELS, SUBSCRIPTION_STATUS_LABELS].flatMap((map) => Object.values(map));
    expect(labels.filter((label) => arabicLabel(label) === label)).toEqual([]);
  });

  it("hands downloads through untouched and leaves the service's own objects alone", () => {
    const file = new StreamableFile(Buffer.from('{"statusLabel":"Active"}'));
    expect(localizeResponse(file)).toBe(file);
    const row = { statusLabel: "Active" };
    localizeResponse(row);
    expect(row.statusLabel).toBe("Active");
  });

  it("words the engine's spending alerts in Arabic", () => {
    expect(anomalyArabic("Shopping spending is 12.5% above normal")).toBe("صرفت على Shopping أكثر من المعتاد بنسبة 12.5%");
    expect(anomalyArabic("Food: ৳10 so far in December 2026, against a 6-month average of ৳5.")).toBe(
      "Food: ৳10 حتى الآن في كانون الأول 2026، والمعتاد في الشهر حوالي ৳5 (متوسط 6 أشهر).",
    );
    expect(anomalyArabic("Something else")).toBe("Something else");
  });
});
