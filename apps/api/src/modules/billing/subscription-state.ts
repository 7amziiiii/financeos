import type { SubscriptionRow } from "./entitlements.service.js";

/**
 * A card subscription Stripe may still charge, read from what is saved rather
 * than from the plan in effect: past due stays true after the grace period,
 * because Stripe can go on retrying the card.
 */
export function holdsCardSubscription(row: SubscriptionRow | null | undefined): row is SubscriptionRow & { providerSubscriptionId: string } {
  return Boolean(row?.provider === "stripe" && row.providerSubscriptionId && ["active", "past_due", "trialing"].includes(row.status));
}

/**
 * Time already paid for (SSLCommerz) or given by an admin that has not run
 * out. An active plan without an end date runs until an admin changes it; a
 * canceled one without an end date is already over.
 */
export function holdsPrepaidPeriod(row: SubscriptionRow | null | undefined, now = new Date()): row is SubscriptionRow {
  if ((row?.provider !== "sslcommerz" && row?.provider !== "manual") || row.plan === "free") return false;
  if (row.status !== "active" && row.status !== "canceled") return false;
  return row.currentPeriodEnd ? row.currentPeriodEnd > now : row.status === "active";
}
