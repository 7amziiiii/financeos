import { describe, expect, it } from "vitest";
import { cardLapsed, firstProvider, isPrepaid, prepaidBlock } from "./plan-choice";

const prepaid = { plan: "pro", status: "active", provider: "sslcommerz", currentPeriodEnd: "2027-06-01T00:00:00.000Z", hasStripeSubscription: false } as const;
const free = { plan: "free", status: "active", provider: null, currentPeriodEnd: null, hasStripeSubscription: false } as const;

describe("choosing a plan", () => {
  it("offers only a payment that adds to prepaid time", () => {
    expect(prepaidBlock(prepaid, "pro", "sslcommerz")).toBeNull();
    expect(prepaidBlock(prepaid, "pro", "stripe")).toBe("card");
    expect(prepaidBlock(prepaid, "business", "sslcommerz")).toBe("switch");
    expect(prepaidBlock({ ...prepaid, provider: "manual", currentPeriodEnd: null }, "pro", "sslcommerz")).toBe("open");
    expect(prepaidBlock(free, "pro", "stripe")).toBeNull();
    expect(isPrepaid({ ...prepaid, provider: "manual", status: "trialing" })).toBe(false);
  });

  it("starts on the payment method that can add to prepaid time", () => {
    expect(firstProvider(["stripe", "sslcommerz"], prepaid)).toBe("sslcommerz");
    expect(firstProvider(["stripe"], prepaid)).toBe("stripe");
    expect(firstProvider(["stripe", "sslcommerz"], free)).toBe("stripe");
    expect(firstProvider([], prepaid)).toBeNull();
  });

  it("still leads to the card settings after a failed payment ended the plan", () => {
    expect(cardLapsed({ ...free, status: "expired", hasStripeSubscription: true })).toBe(true);
    expect(cardLapsed({ ...free, status: "canceled", hasStripeSubscription: true })).toBe(false);
    expect(cardLapsed({ ...free, status: "expired" })).toBe(false);
  });
});
