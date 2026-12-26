import type { BillingOverview } from "@/lib/api/types/billing";

type Overview = Pick<BillingOverview, "plan" | "status" | "provider" | "currentPeriodEnd" | "hasStripeSubscription">;
export type CheckoutProvider = "stripe" | "sslcommerz";

/** Time already paid for (SSLCommerz) or given by an admin; a new payment must add to it, never replace it. */
export function isPrepaid(overview: Overview): boolean {
  return overview.plan !== "free" && overview.status !== "trialing" && (overview.provider === "sslcommerz" || overview.provider === "manual");
}

/** The grace period after a failed card payment is over, but the card subscription is still there to fix. */
export function cardLapsed(overview: Overview): boolean {
  return overview.plan === "free" && overview.status === "expired" && overview.hasStripeSubscription;
}

/** The payment method to start with: one that can add to prepaid time, when there is any. */
export function firstProvider(ready: CheckoutProvider[], overview: Overview): CheckoutProvider | null {
  return (isPrepaid(overview) ? ready.find((p) => p === "sslcommerz") : undefined) ?? ready[0] ?? null;
}

/**
 * Why a plan can't be paid for now (the API refuses the same): the current
 * plan has no end, another plan has to wait for it to end, or a card would
 * start a new period instead of adding to it.
 */
export function prepaidBlock(overview: Overview, planId: string, provider: CheckoutProvider | null): "open" | "switch" | "card" | null {
  if (!isPrepaid(overview)) return null;
  if (!overview.currentPeriodEnd) return "open";
  if (planId !== overview.plan) return "switch";
  return provider === "stripe" ? "card" : null;
}
