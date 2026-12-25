import { describe, expect, it } from "vitest";
import { localizeReviewReasons, reviewReasonArabic } from "../../src/modules/ledger/review-reason.ar.js";

describe("review reasons in Arabic", () => {
  it("translates reasons from captures, integrations, the API and the ledger", () => {
    for (const reason of [
      "Needs amount, account · A rule asks for review",
      "Possible duplicate of a transaction recorded on 2026-01-02 (same amount, same day)",
      "Received through the API: choose the account",
      "Above your review threshold",
      "Deleted by user",
    ])
      expect(reviewReasonArabic(reason).replace(/API/g, ""), reason).not.toMatch(/[A-Za-z]/);
    expect(reviewReasonArabic("my own words")).toBe("my own words");
  });

  it("changes nothing else in the response", () => {
    const row = { reviewReason: "Deleted by user", notes: "Deleted by user", createdAt: new Date(0) };
    const page = localizeReviewReasons({ items: [row], total: 1 });
    expect(page.items[0]).toEqual({ ...row, reviewReason: "حذفها المستخدم" });
    expect(localizeReviewReasons({ reviewReason: null })).toEqual({ reviewReason: null });
    const detail = localizeReviewReasons({ possibleDuplicates: [{ id: "1", reasons: ["Same amount", "2 days apart", "Same merchant"] }] });
    expect(detail.possibleDuplicates[0]?.id).toBe("1");
    expect(detail.possibleDuplicates[0]?.reasons.join()).not.toMatch(/[A-Za-z]/);
  });
});
