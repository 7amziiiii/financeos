import { Test, type TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../../src/app.module.js";
import type { SessionUser } from "../../src/common/context.js";
import { db } from "../../src/db/index.js";
import { billingPayments, billingSubscriptions } from "../../src/db/schema/index.js";
import { translateErrorMessage } from "../../src/i18n/errors.ar.js";
import { BillingService } from "../../src/modules/billing/billing.service.js";
import { BillingAdminService } from "../../src/modules/billing/billing-admin.service.js";
import { forgetBillingConfig } from "../../src/modules/billing/billing-config.js";
import { EntitlementsService } from "../../src/modules/billing/entitlements.service.js";
import { BILLING_FETCH } from "../../src/modules/billing/http.js";
import { PaymentsService } from "../../src/modules/billing/payments.service.js";
import { StripeService } from "../../src/modules/billing/stripe.service.js";
import { signTimestampedHeader } from "../../src/modules/integrations/connectors/signatures.js";
import { enableBilling, FakeFetch, jsonResponse } from "../fixtures/billing.js";
import { createUser, resetDatabase, shutdown, type TestUser } from "./harness.js";

const WEBHOOK_SECRET = "whsec_test_0123456789abcdef";
const DAY = 86_400_000;
const fetcher = new FakeFetch();

let moduleRef: TestingModule;
let billing: BillingService;
let stripe: StripeService;
let payments: PaymentsService;
let entitlements: EntitlementsService;
let admin: BillingAdminService;
let user: TestUser;
let sessionUser: SessionUser;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(BILLING_FETCH)
    .useValue(fetcher.fn)
    .compile();
  billing = moduleRef.get(BillingService, { strict: false });
  stripe = moduleRef.get(StripeService, { strict: false });
  payments = moduleRef.get(PaymentsService, { strict: false });
  entitlements = moduleRef.get(EntitlementsService, { strict: false });
  admin = moduleRef.get(BillingAdminService, { strict: false });
});

afterAll(async () => {
  await moduleRef?.close();
  await shutdown();
});

beforeEach(async () => {
  await resetDatabase();
  forgetBillingConfig();
  fetcher.reset();
  user = await createUser("Tanvir Ahmed");
  sessionUser = { id: user.userId, name: "Tanvir Ahmed", email: user.email, role: "user" };
  await enableBilling({
    trial: { enabled: false },
    stripe: { secretKey: "sk_test_0123456789abcdef", webhookSecret: WEBHOOK_SECRET },
    sslcommerz: { storeId: "teststore", storePassword: "teststore@ssl", sandbox: true },
  });
});

/** A refusal the user can read in Arabic too. */
async function refusal(attempt: Promise<unknown>) {
  const error = await attempt.then(
    () => null,
    (e: { status: number; code: string; message: string }) => e,
  );
  if (!error) throw new Error("Expected this to be refused");
  expect(translateErrorMessage(error.message, "ar-PS")).toMatch(/^[\u0600-\u06ff].*\.$/);
  return { status: error.status, code: error.code };
}

const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);
const unix = (date: Date) => Math.floor(date.getTime() / 1000);

let eventSeq = 0;
/** Delivers a signed event that Stripe created at `at`. */
function deliver(type: string, object: Record<string, unknown>, at = new Date(), previous?: Record<string, unknown>) {
  eventSeq += 1;
  const data = previous ? { object, previous_attributes: previous } : { object };
  const raw = Buffer.from(JSON.stringify({ id: `evt_${eventSeq}`, type, created: unix(at), data }));
  return stripe.handleWebhook(raw, signTimestampedHeader(WEBHOOK_SECRET, raw, new Date()));
}

const subscriptionRow = async () => (await db.select().from(billingSubscriptions).where(eq(billingSubscriptions.userId, user.userId)))[0];

/** The user's saved subscription: a running monthly Pro plan paid by card, unless changed. */
async function saveRow(patch: Partial<typeof billingSubscriptions.$inferInsert> = {}) {
  await db.insert(billingSubscriptions).values({
    userId: user.userId,
    plan: "pro",
    status: "active",
    provider: "stripe",
    providerCustomerId: "cus_T1",
    providerSubscriptionId: "sub_B",
    interval: "month",
    currentPeriodStart: daysFromNow(-2),
    currentPeriodEnd: daysFromNow(28),
    ...patch,
  });
}
const prepaid = { provider: "sslcommerz" as const, providerSubscriptionId: null, interval: "year" as const, currentPeriodEnd: daysFromNow(330) };

const subscription = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  customer: "cus_T1",
  status: "active",
  cancel_at_period_end: false,
  metadata: { userId: user.userId, plan: "pro", interval: "month" },
  items: {
    data: [
      {
        price: { id: "price_pro", currency: "usd", unit_amount: 500, recurring: { interval: "month", interval_count: 1 } },
        current_period_start: unix(daysFromNow(-1)),
        current_period_end: unix(daysFromNow(29)),
      },
    ],
  },
  ...patch,
});

/** Stripe's API: a customer, a checkout page, and the subscriptions given by id and status. */
function stripeApi(subscriptions: Record<string, string> = {}) {
  fetcher.handler = (call) => {
    const path = call.url.replace("https://api.stripe.com/v1", "");
    if (path === "/customers") return jsonResponse({ id: "cus_T1" });
    if (path === "/checkout/sessions") return jsonResponse({ id: "cs_new", url: "https://checkout.stripe.com/c/pay/cs_new" });
    if (path.startsWith("/subscriptions?")) return jsonResponse({ data: Object.entries(subscriptions).map(([id, status]) => ({ id, status })) });
    const id = path.match(/^\/subscriptions\/(\w+)$/)?.[1];
    if (id && subscriptions[id]) return jsonResponse({ id, status: call.method === "DELETE" ? "canceled" : subscriptions[id] });
    if (call.url.includes("/gwprocess/v4/api.php")) return jsonResponse({ status: "SUCCESS", GatewayPageURL: "https://sandbox.sslcommerz.com/pay" });
    return jsonResponse({ error: { message: `No such resource ${path}`, code: "resource_missing" } }, 404);
  };
}

const cardCheckout = (plan: "pro" | "business" = "pro") => billing.checkout(sessionUser, { purpose: "plan", plan, interval: "month", provider: "stripe" });
const sslCheckout = (plan: "pro" | "business" = "pro") => billing.checkout(sessionUser, { purpose: "plan", plan, interval: "month", provider: "sslcommerz" });

/** Starts a Pro checkout by card; returns the session Stripe reports as completed. */
async function startCheckout(subscriptionId = "sub_B") {
  stripeApi();
  await cardCheckout();
  const [payment] = await db.select().from(billingPayments).where(eq(billingPayments.providerRef, "cs_new"));
  return {
    id: "cs_new",
    mode: "subscription",
    payment_status: "paid",
    amount_total: 500,
    currency: "usd",
    customer: "cus_T1",
    subscription: subscriptionId,
    invoice: "in_first",
    metadata: { userId: user.userId, purpose: "plan", plan: "pro", interval: "month", paymentId: payment?.id },
  };
}

describe("events of a subscription the user no longer has", () => {
  it("do not end, fail or replace the new card subscription", async () => {
    await saveRow();
    const before = await subscriptionRow();
    await deliver("customer.subscription.updated", subscription("sub_A", { status: "past_due" }));
    await deliver("invoice.payment_failed", { id: "in_A2", subscription: "sub_A", customer: "cus_T1" });
    await deliver("customer.subscription.updated", subscription("sub_A"));
    await deliver("customer.subscription.deleted", subscription("sub_A", { status: "canceled", ended_at: unix(new Date()) }));
    expect(await subscriptionRow()).toEqual(before);
    expect(await entitlements.forUser(user.userId)).toMatchObject({ plan: "pro", status: "active" });
  });

  it("record a late payment without moving the new subscription", async () => {
    await saveRow({ plan: "business" });
    await deliver("invoice.paid", {
      id: "in_A3",
      billing_reason: "subscription_cycle",
      parent: { subscription_details: { subscription: "sub_A", metadata: { userId: user.userId, plan: "pro", interval: "month" } } },
      customer: "cus_T1",
      amount_paid: 500,
      currency: "usd",
      lines: { data: [{ period: { start: unix(new Date()), end: unix(daysFromNow(400)) } }] },
    });
    expect(await subscriptionRow()).toMatchObject({ providerSubscriptionId: "sub_B", plan: "business" });
    expect((await subscriptionRow())?.currentPeriodEnd?.getTime()).toBeLessThan(daysFromNow(29).getTime());
    const [payment] = await db.select().from(billingPayments).where(eq(billingPayments.providerRef, "in_A3"));
    expect(payment).toMatchObject({ status: "paid", amount: 500, plan: "pro" });
  });

  it("do not end a prepaid plan bought since", async () => {
    await saveRow(prepaid);
    await deliver("customer.subscription.deleted", subscription("sub_A", { status: "canceled", ended_at: unix(new Date()) }));
    await deliver("invoice.payment_failed", { id: "in_A2", subscription: "sub_A", customer: "cus_T1" });
    expect(await subscriptionRow()).toMatchObject({ provider: "sslcommerz", status: "active", currentPeriodEnd: prepaid.currentPeriodEnd });
  });

  it("a new subscription still replaces one that has ended, in whichever order its events arrive", async () => {
    await saveRow({ providerSubscriptionId: "sub_A", status: "canceled", currentPeriodEnd: daysFromNow(-10) });
    const session = await startCheckout();
    await deliver("invoice.paid", {
      id: "in_first",
      billing_reason: "subscription_create",
      subscription: "sub_B",
      customer: "cus_T1",
      amount_paid: 500,
      lines: { data: [{ period: { start: unix(new Date()), end: unix(daysFromNow(30)) } }] },
    });
    await deliver("checkout.session.completed", session);
    expect(await subscriptionRow()).toMatchObject({ providerSubscriptionId: "sub_B", status: "active", plan: "pro" });
    await deliver("customer.subscription.updated", subscription("sub_B", { cancel_at_period_end: true }), daysFromNow(0.001));
    expect(await subscriptionRow()).toMatchObject({ providerSubscriptionId: "sub_B", status: "active", cancelAtPeriodEnd: true });
  });
});

describe("paying while something is already paid or being charged", () => {
  const lapsed = { status: "past_due" as const, metadata: { pastDueAt: daysFromNow(-8).toISOString() }, currentPeriodEnd: daysFromNow(-8) };

  it("refuses a second plan while Stripe may still charge the failed one, even after the grace period", async () => {
    await saveRow(lapsed);
    expect(await entitlements.forUser(user.userId)).toMatchObject({ plan: "free", status: "expired" });
    stripeApi({ sub_B: "past_due" });
    await expect(cardCheckout()).rejects.toMatchObject({ code: "subscription_exists" });
    expect(await refusal(sslCheckout())).toEqual({ status: 409, code: "subscription_exists" });
    expect(await db.$count(billingPayments)).toBe(0);
    expect((await billing.overview(sessionUser)).hasStripeSubscription).toBe(true);
    // Stripe doesn't answer: don't risk charging twice.
    fetcher.handler = () => jsonResponse({ error: { message: "Stripe is down" } }, 500);
    await expect(cardCheckout()).rejects.toMatchObject({ code: "subscription_exists" });
  });

  it("allows it once Stripe says the failed subscription is over, even if that event never came", async () => {
    await saveRow(lapsed);
    stripeApi({ sub_B: "canceled" });
    await expect(cardCheckout()).resolves.toEqual({ url: "https://checkout.stripe.com/c/pay/cs_new" });
  });

  it("refuses a card checkout or another plan while a prepaid period is running", async () => {
    await saveRow({ ...prepaid, plan: "business" });
    stripeApi();
    expect(await refusal(cardCheckout("business"))).toEqual({ status: 409, code: "prepaid_running" });
    expect(await refusal(sslCheckout("pro"))).toEqual({ status: 409, code: "prepaid_running" });
    expect(await db.$count(billingPayments)).toBe(0);
    // The same plan is added to the end, and credits can still be bought by card.
    await expect(sslCheckout("business")).resolves.toMatchObject({ url: expect.any(String) });
    await expect(billing.checkout(sessionUser, { purpose: "credits", packId: "credits-500", provider: "stripe" })).resolves.toMatchObject({
      url: expect.any(String),
    });
  });

  it("refuses to sell a plan that has no end date, and allows paying once a prepaid period is over", async () => {
    await saveRow({ provider: "manual", providerSubscriptionId: null, currentPeriodEnd: null });
    stripeApi();
    expect(await refusal(sslCheckout())).toEqual({ status: 409, code: "prepaid_running" });
    await db
      .update(billingSubscriptions)
      .set({ currentPeriodEnd: daysFromNow(-1) })
      .where(eq(billingSubscriptions.userId, user.userId));
    await expect(cardCheckout("business")).resolves.toMatchObject({ url: expect.any(String) });
  });

  it("adds a prepaid payment to the end of a plan an admin set to stop, and never shortens an open-ended one", async () => {
    await saveRow({ ...prepaid, provider: "manual", status: "canceled" });
    const extended = await payments.extendPrepaid(user.userId, "pro", "month", "sslcommerz");
    expect(extended.currentPeriodEnd?.getTime()).toBeGreaterThan(prepaid.currentPeriodEnd.getTime());
    await payments.upsertSubscription(user.userId, { currentPeriodEnd: null });
    expect((await payments.extendPrepaid(user.userId, "pro", "month", "sslcommerz")).currentPeriodEnd).toBeNull();
  });

  it("sells a plan again after an admin stopped one without an end date, for the time paid and no longer", async () => {
    await saveRow({ provider: "manual", providerSubscriptionId: null, status: "canceled", currentPeriodEnd: null });
    expect(await entitlements.forUser(user.userId)).toMatchObject({ plan: "free" });
    stripeApi();
    await expect(cardCheckout()).resolves.toMatchObject({ url: expect.any(String) });
    await expect(sslCheckout("business")).resolves.toMatchObject({ url: expect.any(String) });
    const paid = await payments.extendPrepaid(user.userId, "pro", "month", "sslcommerz");
    expect(paid.currentPeriodEnd?.getTime()).toBeLessThan(daysFromNow(32).getTime());
  });
});

describe("events that arrive late or twice", () => {
  it("a late payment failure does not undo an invoice that was paid since", async () => {
    await saveRow();
    const failedAt = daysFromNow(-2);
    await deliver("invoice.paid", {
      id: "in_renewal",
      billing_reason: "subscription_cycle",
      subscription: "sub_B",
      customer: "cus_T1",
      amount_paid: 500,
      currency: "usd",
      lines: { data: [{ period: { start: unix(daysFromNow(-2)), end: unix(daysFromNow(28)) } }] },
    });
    await deliver("invoice.payment_failed", { id: "in_renewal", subscription: "sub_B", customer: "cus_T1" }, failedAt);
    expect(await subscriptionRow()).toMatchObject({ status: "active" });
    // Paid some other way (nothing charged, so no payment row): the newer subscription event settles it.
    await deliver("customer.subscription.updated", subscription("sub_B"));
    await deliver("invoice.payment_failed", { id: "in_other", subscription: "sub_B", customer: "cus_T1" }, failedAt);
    expect(await subscriptionRow()).toMatchObject({ status: "active" });
    expect((await subscriptionRow())?.metadata).not.toHaveProperty("pastDueAt");
  });

  it("a real failure is still handled when the subscription event comes first, and a paid invoice clears it", async () => {
    await saveRow();
    await deliver("customer.subscription.updated", subscription("sub_B", { status: "past_due" }));
    await deliver("invoice.payment_failed", { id: "in_f", subscription: "sub_B", customer: "cus_T1" }, new Date(Date.now() - 2000));
    expect(await subscriptionRow()).toMatchObject({ status: "past_due", metadata: { failedInvoiceNotified: "in_f" } });
    // An older invoice paid long ago, delivered again, does not hide the failure.
    const paid = { billing_reason: "subscription_cycle", subscription: "sub_B", customer: "cus_T1", amount_paid: 500, currency: "usd" };
    await deliver("invoice.paid", { id: "in_old", ...paid }, daysFromNow(-2));
    expect(await subscriptionRow()).toMatchObject({ status: "past_due" });
    await deliver("invoice.paid", { id: "in_f", ...paid }, daysFromNow(0.001));
    expect(await subscriptionRow()).toMatchObject({ status: "active" });
  });

  it("a repeated checkout event does not take back a cancellation", async () => {
    const session = await startCheckout();
    await deliver("checkout.session.completed", session);
    await deliver("customer.subscription.updated", subscription("sub_B", { cancel_at_period_end: true }));
    await deliver("checkout.session.completed", session);
    expect(await subscriptionRow()).toMatchObject({ status: "active", cancelAtPeriodEnd: true });

    await deliver("customer.subscription.deleted", subscription("sub_B", { status: "canceled", ended_at: unix(new Date()) - 5 }));
    await deliver("checkout.session.completed", session);
    expect(await subscriptionRow()).toMatchObject({ status: "canceled" });
    expect(await entitlements.forUser(user.userId)).toMatchObject({ plan: "free" });
  });

  it("a first checkout event that comes after the subscription ended does not start it", async () => {
    const session = await startCheckout();
    await deliver("customer.subscription.created", subscription("sub_B"));
    await deliver("customer.subscription.deleted", subscription("sub_B", { status: "canceled", ended_at: unix(new Date()) - 5 }));
    await deliver("checkout.session.completed", session);
    expect(await entitlements.forUser(user.userId)).toMatchObject({ plan: "free" });
    expect((await db.select().from(billingPayments))[0]).toMatchObject({ status: "paid" });
  });

  it("a checkout whose activation failed is applied when Stripe sends it again", async () => {
    const session = await startCheckout();
    const upsert = payments.upsertSubscription;
    payments.upsertSubscription = async () => {
      throw new Error("database went away");
    };
    try {
      await expect(deliver("checkout.session.completed", session)).rejects.toThrow("database went away");
    } finally {
      payments.upsertSubscription = upsert;
    }
    await deliver("checkout.session.completed", session);
    expect(await entitlements.forUser(user.userId)).toMatchObject({ plan: "pro", status: "active" });
  });
});

describe("changing plan in Stripe's portal", () => {
  const price = (id: string, amount: number, extra: Record<string, unknown> = {}) => ({
    data: [
      {
        price: { id, currency: "usd", unit_amount: amount, recurring: { interval: "month", interval_count: 1 }, ...extra },
        current_period_end: unix(daysFromNow(29)),
      },
    ],
  });
  const business = { userId: "", plan: "business", interval: "month" };

  it("follows the new price although the subscription's metadata still names the old plan", async () => {
    await saveRow({ plan: "business" });
    await deliver("customer.subscription.updated", subscription("sub_B", { metadata: business, items: price("price_b", 1_500) }));
    expect(await subscriptionRow()).toMatchObject({ plan: "business" });
    await deliver("customer.subscription.updated", subscription("sub_B", { metadata: business, items: price("price_p", 500) }));
    expect(await subscriptionRow()).toMatchObject({ plan: "pro" });
    // Later events carry the same stale metadata.
    await deliver("customer.subscription.updated", subscription("sub_B", { metadata: business, items: price("price_p", 500), cancel_at_period_end: true }));
    expect(await subscriptionRow()).toMatchObject({ plan: "pro", cancelAtPeriodEnd: true });
  });

  it("recognises the change on a subscription saved before price ids were kept", async () => {
    await saveRow({ plan: "business" });
    await deliver("customer.subscription.updated", subscription("sub_B", { metadata: business, items: price("price_p", 500) }), new Date(), {
      items: price("price_b", 1_500),
    });
    expect(await subscriptionRow()).toMatchObject({ plan: "pro" });
  });

  it("reads the plan from the price's own metadata or lookup key", async () => {
    await saveRow();
    await deliver("customer.subscription.updated", subscription("sub_B", { items: price("price_x", 1_234, { metadata: { plan: "business" } }) }));
    expect(await subscriptionRow()).toMatchObject({ plan: "business" });
    await deliver("customer.subscription.updated", subscription("sub_B", { items: price("price_y", 999, { lookup_key: "pro_monthly" }) }));
    expect(await subscriptionRow()).toMatchObject({ plan: "pro" });
  });

  it("keeps the plan when the price did not change, or matches no plan", async () => {
    // An old Business price that today happens to be the price of Pro.
    await saveRow({ plan: "business" });
    await deliver("customer.subscription.updated", subscription("sub_B", { metadata: business, items: price("price_old", 500) }));
    await deliver("customer.subscription.updated", subscription("sub_B", { metadata: business, items: price("price_old", 500) }));
    expect(await subscriptionRow()).toMatchObject({ plan: "business" });
    await deliver("customer.subscription.updated", subscription("sub_B", { metadata: business, items: price("price_odd", 777) }));
    expect(await subscriptionRow()).toMatchObject({ plan: "business" });
  });
});

describe("a card subscription and an admin or a deleted account", () => {
  const actor = { id: "admin", email: "admin@example.com" };
  const free = { plan: "free" as const, status: "active" as const };

  it("setting a plan is refused while the card is still charged, and works once Stripe has ended it", async () => {
    await saveRow();
    stripeApi({ sub_B: "active" });
    expect(await refusal(admin.setPlan(user.userId, free, actor))).toEqual({ status: 409, code: "card_subscription_running" });
    expect(await subscriptionRow()).toMatchObject({ provider: "stripe", providerSubscriptionId: "sub_B", plan: "pro" });
    stripeApi({ sub_B: "canceled" });
    await expect(admin.setPlan(user.userId, free, actor)).resolves.toMatchObject({ plan: "free" });
  });

  it("deleting an account cancels every running subscription of its Stripe customer, whatever the saved plan says", async () => {
    await saveRow({ provider: "manual", providerSubscriptionId: null });
    stripeApi({ sub_A: "active", sub_old: "canceled", sub_C: "past_due" });
    await expect(billing.closeForDeletion(user.userId)).resolves.toEqual({ canceled: true });
    const canceled = fetcher.calls.filter((c) => c.method === "DELETE").map((c) => c.url.split("/").pop());
    expect(canceled).toEqual(["sub_A", "sub_C"]);
  });

  it("deleting an account goes on when Stripe already ended the subscription and its event never came", async () => {
    await saveRow();
    const answer = (get: Response) => {
      fetcher.handler = (call) => {
        if (call.url.includes("/subscriptions?")) return jsonResponse({ data: [] });
        return call.method === "GET" ? get : jsonResponse({ error: { message: "No such subscription", code: "resource_missing" } }, 404);
      };
    };
    // Not found at all may be the wrong Stripe account: the card could still be charged.
    answer(jsonResponse({ error: { message: "No such subscription", code: "resource_missing" } }, 404));
    await expect(billing.closeForDeletion(user.userId)).rejects.toMatchObject({ code: "subscription_cancel_failed" });
    answer(jsonResponse({ id: "sub_B", status: "canceled" }));
    await expect(billing.closeForDeletion(user.userId)).resolves.toEqual({ canceled: true });
  });

  it("deleting an account waits when Stripe can't say whether anything is still charged", async () => {
    await saveRow({ provider: null, providerSubscriptionId: null, plan: "free" });
    fetcher.handler = () => jsonResponse({ error: { message: "Stripe is down" } }, 500);
    await expect(billing.closeForDeletion(user.userId)).rejects.toMatchObject({ code: "subscription_cancel_failed" });
    // Unknown to this Stripe account (a 400, as the id is a parameter and not in the path): nothing to cancel.
    fetcher.handler = () => jsonResponse({ error: { message: "No such customer", code: "resource_missing" } }, 400);
    await expect(billing.closeForDeletion(user.userId)).resolves.toEqual({ canceled: false });
  });
});
