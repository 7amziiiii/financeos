import type { BillingConfigView } from "@financeos/core";
import { describe, expect, it } from "vitest";
import { resolveBillingConfig } from "../../src/modules/billing/billing-config.js";
import { localizeBillingTest, localizeBillingView } from "../../src/modules/billing/billing-copy.ar.js";

describe("Arabic billing admin messages", () => {
  it("translates every secret problem on a copy, leaving the shared configuration in English", () => {
    const { problems } = resolveBillingConfig({
      value: {
        providers: {
          stripe: { secretKeyEncrypted: "broken", webhookSecretEncrypted: "broken" },
          sslcommerz: { storePasswordEncrypted: "broken" },
        },
      },
      updatedAt: new Date(),
      updatedBy: null,
    });
    expect(problems).toHaveLength(3);
    const view = { problems } as BillingConfigView;
    for (const text of localizeBillingView(view, "ar-PS").problems) expect(text).not.toMatch(/The saved|decrypted/);
    expect(problems[0]).toContain("The saved Stripe secret key");
    expect(localizeBillingView(view, "en")).toBe(view);
  });

  it("translates test results, including the added webhook reminder, and keeps provider messages", () => {
    const ar = (message: string) => localizeBillingTest({ ok: true, message }, "ar-PS").message;
    expect(ar("Connected to Stripe (test mode). Add the webhook signing secret so payments are recorded.")).toBe(
      "تم الاتصال بـ Stripe (مدفوعات تجريبية). أضف رمز الحماية (Webhook signing secret) لتُسجَّل المدفوعات.",
    );
    expect(ar("Stripe: Invalid API Key provided")).toBe("Stripe: Invalid API Key provided");
  });
});
