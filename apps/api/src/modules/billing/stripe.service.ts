import { type BillingInterval, type BillingStatus, PLAN_IDS, type PlanId, type PublicPlan, uuidv7 } from "@financeos/core";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { and, eq, or } from "drizzle-orm";
import { badRequest, DomainError, unprocessable } from "../../common/errors.js";
import { db, type Executor } from "../../db/index.js";
import { billingPayments, billingSubscriptions, users } from "../../db/schema/index.js";
import { env } from "../../env.js";
import { localeForUser, pick } from "../../i18n/locale.js";
import { verifyTimestampedHeader } from "../integrations/connectors/signatures.js";
import { appLink, sendEmail } from "../system/email.service.js";
import { type BillingConfig, loadBillingConfig } from "./billing-config.js";
import type { SubscriptionRow } from "./entitlements.service.js";
import { BILLING_FETCH, type BillingFetch, formEncode } from "./http.js";
import { type PaymentRow, PaymentsService } from "./payments.service.js";
import { addInterval, fromUnix } from "./periods.js";
import { holdsCardSubscription, holdsPrepaidPeriod } from "./subscription-state.js";

const STRIPE_API = "https://api.stripe.com/v1";

type StripeObject = Record<string, unknown> & { id: string };
type StripeEvent = { id: string; type: string; created: number; data: { object: StripeObject; previous_attributes?: Record<string, unknown> } };

const str = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
/** An expandable Stripe field: an id string or an object with an id. */
const idOf = (value: unknown): string | null => str(value) ?? str(obj(value).id);
const planOf = (value: unknown): PlanId | null => (PLAN_IDS.includes(value as PlanId) ? (value as PlanId) : null);
const intervalOf = (value: unknown): BillingInterval | null => (value === "month" || value === "year" ? value : null);

/** The price of a subscription's only item. */
const priceOf = (subscription: Record<string, unknown>) => obj(obj((obj(subscription.items).data as unknown[] | undefined)?.[0]).price);

/** The plan a price is marked with in Stripe: metadata `plan`, or a lookup key such as "pro" or "business_yearly". */
const taggedPlan = (price: Record<string, unknown>) => planOf(obj(price.metadata).plan) ?? planOf(str(price.lookup_key)?.split(/[^a-z]/)[0]);

/** The one plan offered at this price, if exactly one is. */
export function planAtPrice(plans: Record<PlanId, PublicPlan>, price: Record<string, unknown>): PlanId | null {
  const { interval, interval_count: every } = obj(price.recurring);
  if (every !== undefined && every !== 1) return null;
  const currency = str(price.currency)?.toUpperCase();
  const matches = Object.values(plans).filter((plan) =>
    plan.prices.some((p) => p.amount > 0 && p.amount === price.unit_amount && p.currency === currency && p.interval === interval),
  );
  return matches.length === 1 ? (matches[0]?.id ?? null) : null;
}

/** Subscriptions that can never be charged again. */
const ENDED = ["canceled", "incomplete_expired"];

export const successUrl = () => appLink("/settings/billing?checkout=success");
export const cancelUrl = () => appLink("/settings/billing?checkout=canceled");

/**
 * Stripe over its REST API (no SDK): Checkout for plans (subscriptions) and
 * credit packs (one-time), the billing portal, cancel/resume, and the signed
 * webhook that keeps plans and payments in step with Stripe.
 */
@Injectable()
export class StripeService {
  private readonly logger = new Logger("Stripe");

  constructor(
    @Inject(BILLING_FETCH) private readonly fetcher: BillingFetch,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  private async call<T = StripeObject>(
    secretKey: string | null,
    method: "GET" | "POST" | "DELETE",
    path: string,
    params?: Record<string, unknown>,
  ): Promise<T> {
    if (!secretKey) throw unprocessable("Stripe isn't set up on this server", "stripe_not_configured");
    const body = params ? formEncode(params) : undefined;
    const response = await this.fetcher(`${STRIPE_API}${path}${method === "GET" && body ? `?${body}` : ""}`, {
      method,
      headers: { Authorization: `Bearer ${secretKey}`, ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
      body: method === "POST" ? (body ?? "") : undefined,
    });
    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const message = str(obj(json.error).message) ?? `HTTP ${response.status}`;
      this.logger.warn(`Stripe ${method} ${path} failed: ${message}`);
      // 404 when the missing id is in the path, 400 with this code when it is a parameter.
      const missing = response.status === 404 || obj(json.error).code === "resource_missing";
      throw unprocessable(`Stripe: ${message}`, missing ? "stripe_not_found" : "stripe_error");
    }
    return json as T;
  }

  /** Checks the secret key (GET /v1/balance). */
  async test(secretKey: string): Promise<{ ok: boolean; message: string }> {
    try {
      const balance = await this.call<{ livemode?: boolean }>(secretKey, "GET", "/balance");
      return { ok: true, message: `Connected to Stripe (${balance.livemode ? "live" : "test"} mode)` };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  /** The user's Stripe customer, created on first checkout and remembered on their subscription row. */
  private async customerFor(config: BillingConfig, user: { id: string; email: string; name: string }): Promise<string> {
    const row = await this.payments.subscriptionOf(user.id);
    if (row?.providerCustomerId?.startsWith("cus_")) return row.providerCustomerId;
    const customer = await this.call(config.stripe.secretKey, "POST", "/customers", { email: user.email, name: user.name, metadata: { userId: user.id } });
    await this.payments.upsertSubscription(
      user.id,
      row ? { providerCustomerId: customer.id } : { plan: "free", status: "active", providerCustomerId: customer.id },
    );
    return customer.id;
  }

  async checkout(
    config: BillingConfig,
    user: { id: string; email: string; name: string },
    item:
      | { purpose: "plan"; plan: PlanId; interval: BillingInterval; amount: number; currency: string }
      | { purpose: "credits"; packId: string; credits: number; amount: number; currency: string },
  ): Promise<{ url: string }> {
    const customer = await this.customerFor(config, user);
    const paymentId = uuidv7();
    const currency = item.currency.toLowerCase();
    const common = {
      customer,
      client_reference_id: user.id,
      success_url: successUrl(),
      cancel_url: cancelUrl(),
    };
    const session =
      item.purpose === "plan"
        ? await this.call(config.stripe.secretKey, "POST", "/checkout/sessions", {
            ...common,
            mode: "subscription",
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency,
                  unit_amount: item.amount,
                  recurring: { interval: item.interval },
                  product_data: { name: `FinanceOS ${config.plans[item.plan].name}` },
                },
              },
            ],
            metadata: { userId: user.id, purpose: "plan", plan: item.plan, interval: item.interval, paymentId },
            subscription_data: { metadata: { userId: user.id, plan: item.plan, interval: item.interval } },
          })
        : await this.call(config.stripe.secretKey, "POST", "/checkout/sessions", {
            ...common,
            mode: "payment",
            line_items: [
              {
                quantity: 1,
                price_data: { currency, unit_amount: item.amount, product_data: { name: `${item.credits.toLocaleString("en-US")} AI credits` } },
              },
            ],
            metadata: { userId: user.id, purpose: "credits", packId: item.packId, paymentId },
            payment_intent_data: { metadata: { userId: user.id, purpose: "credits", paymentId } },
          });
    const url = str(session.url);
    if (!url) throw unprocessable("Stripe did not return a checkout page", "stripe_error");
    await this.payments.create({
      id: paymentId,
      userId: user.id,
      provider: "stripe",
      providerRef: session.id,
      purpose: item.purpose,
      plan: item.purpose === "plan" ? item.plan : null,
      interval: item.purpose === "plan" ? item.interval : null,
      credits: item.purpose === "credits" ? item.credits : null,
      amount: item.amount,
      currency: item.currency,
      metadata: item.purpose === "credits" ? { packId: item.packId } : {},
    });
    return { url };
  }

  async portal(config: BillingConfig, row: SubscriptionRow | null): Promise<{ url: string }> {
    if (!row?.providerCustomerId?.startsWith("cus_")) throw badRequest("There is no card subscription to manage", "no_stripe_customer");
    const session = await this.call(config.stripe.secretKey, "POST", "/billing_portal/sessions", {
      customer: row.providerCustomerId,
      return_url: appLink("/settings/billing"),
    });
    const url = str(session.url);
    if (!url) throw unprocessable("Stripe did not return a portal link", "stripe_error");
    return { url };
  }

  /** Ends the card subscription straight away, with no further charges (the account is being deleted). One that already ended is fine. */
  async cancelNow(config: BillingConfig, subscriptionId: string) {
    const path = `/subscriptions/${encodeURIComponent(subscriptionId)}`;
    try {
      await this.call(config.stripe.secretKey, "DELETE", path);
    } catch (error) {
      const current = await this.call(config.stripe.secretKey, "GET", path).catch(() => null);
      if (!ENDED.includes(str(current?.status) ?? "")) throw error;
    }
  }

  /** Every subscription of a customer that Stripe may still charge, whether or not it is the one saved here. */
  async runningSubscriptions(config: BillingConfig, customerId: string): Promise<string[]> {
    try {
      const list = await this.call<{ data?: StripeObject[] }>(config.stripe.secretKey, "GET", "/subscriptions", { customer: customerId, limit: 100 });
      return (list.data ?? []).filter((s) => !ENDED.includes(str(s.status) ?? "")).map((s) => s.id);
    } catch (error) {
      if (error instanceof DomainError && error.code === "stripe_not_found") return [];
      throw error;
    }
  }

  /**
   * Whether a saved card subscription can still be charged. Its last event may
   * have been lost, so Stripe is asked; without an answer it counts as running.
   */
  async stillRunning(config: BillingConfig, row: SubscriptionRow): Promise<boolean> {
    if (!holdsCardSubscription(row)) return false;
    try {
      const subscription = await this.call(config.stripe.secretKey, "GET", `/subscriptions/${encodeURIComponent(row.providerSubscriptionId)}`);
      return !ENDED.includes(str(subscription.status) ?? "");
    } catch (error) {
      return !(error instanceof DomainError && error.code === "stripe_not_found");
    }
  }

  /** Cancels at the end of the period (or takes that back). */
  async setCancelAtPeriodEnd(config: BillingConfig, row: SubscriptionRow, cancel: boolean) {
    if (!row.providerSubscriptionId) throw badRequest("There is no card subscription to change", "no_stripe_subscription");
    const subscription = await this.call(config.stripe.secretKey, "POST", `/subscriptions/${encodeURIComponent(row.providerSubscriptionId)}`, {
      cancel_at_period_end: cancel,
    });
    return this.payments.upsertSubscription(row.userId, {
      cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
      canceledAt: cancel ? new Date() : null,
    });
  }

  // --------------------------------------------------------------- webhook

  /**
   * POST /billing/webhooks/stripe. The signature is HMAC-SHA256 of
   * `${t}.${rawBody}` with the endpoint's signing secret, at most five minutes
   * old. Every handler is idempotent: Stripe retries, and events can repeat
   * or arrive out of order.
   */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined, now = new Date()) {
    const config = await loadBillingConfig();
    if (!config.stripe.webhookSecret) throw badRequest("Stripe webhooks aren't set up on this server", "stripe_not_configured");
    if (!rawBody?.length) throw badRequest("Missing request body", "invalid_payload");
    if (!verifyTimestampedHeader({ header: signature, rawBody, secret: config.stripe.webhookSecret, now })) {
      throw badRequest("Invalid Stripe signature", "invalid_signature");
    }
    let event: StripeEvent;
    try {
      event = JSON.parse(rawBody.toString("utf8")) as StripeEvent;
    } catch {
      throw badRequest("Invalid JSON", "invalid_payload");
    }
    const object = event.data?.object;
    if (!object || typeof object !== "object") return { received: true, handled: false };
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await this.onCheckoutCompleted(config, object, now);
        return { received: true, handled: true };
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await this.onSubscription(config, object, event, now);
        return { received: true, handled: true };
      case "invoice.paid":
        await this.onInvoicePaid(object, event, now);
        return { received: true, handled: true };
      case "invoice.payment_failed":
        await this.onInvoiceFailed(config, object, event, now);
        return { received: true, handled: true };
      default:
        return { received: true, handled: false };
    }
  }

  private async onCheckoutCompleted(config: BillingConfig, session: StripeObject, now: Date) {
    const status = str(session.payment_status);
    if (status !== "paid" && status !== "no_payment_required") return;
    const metadata = obj(session.metadata);
    let payment =
      (str(metadata.paymentId) ? await this.payments.byId(str(metadata.paymentId) as string) : null) ?? (await this.payments.byRef("stripe", session.id));
    if (!payment) {
      // A session this server did not record (created elsewhere): record it from its metadata.
      const userId = str(metadata.userId) ?? str(session.client_reference_id);
      const purpose = metadata.purpose === "credits" ? "credits" : metadata.purpose === "plan" ? "plan" : null;
      if (!userId || !purpose) return;
      const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return;
      const pack = purpose === "credits" ? config.creditPacks.find((p) => p.id === metadata.packId) : null;
      payment = await this.payments.create({
        userId,
        provider: "stripe",
        providerRef: session.id,
        purpose,
        plan: planOf(metadata.plan),
        interval: intervalOf(metadata.interval),
        credits: pack?.credits ?? null,
        amount: num(session.amount_total) ?? 0,
        currency: str(session.currency) ?? "usd",
      });
      payment ??= await this.payments.byRef("stripe", session.id);
      if (!payment) return;
    }
    if (payment.provider !== "stripe") return;
    const amount = num(session.amount_total) ?? undefined;
    if (payment.purpose === "credits") {
      await this.payments.markPaid(payment.id, { providerPaymentId: idOf(session.payment_intent), amount, paidAt: now });
      return;
    }
    const invoiceId = idOf(session.invoice);
    await this.payments.markPaid(payment.id, { providerPaymentId: invoiceId, amount, paidAt: now }, (paid, tx) => this.activate(session, paid, now, tx));
  }

  /** Puts the user on the plan a checkout session paid for. */
  private async activate(session: StripeObject, payment: PaymentRow, now: Date, tx: Executor) {
    const metadata = obj(session.metadata);
    const plan = payment.plan ?? planOf(metadata.plan);
    const interval = payment.interval ?? intervalOf(metadata.interval) ?? "month";
    if (!plan) return;
    const subscriptionId = idOf(session.subscription);
    const row = await this.payments.subscriptionOf(payment.userId, tx);
    // The subscription's own events came first and say more (exact period, canceled, ended); keep what they set.
    if (row?.provider === "stripe" && row.plan !== "free" && subscriptionId && row.providerSubscriptionId === subscriptionId) return;
    if (holdsCardSubscription(row) || holdsPrepaidPeriod(row, now)) {
      // Checkout refuses this; it takes a payment page opened earlier. Leave a trace of what was replaced.
      this.logger.warn(
        `Subscription ${subscriptionId} of user ${payment.userId} replaces ${row.provider} plan ${row.plan} (${row.providerSubscriptionId ?? "prepaid"}, until ${row.currentPeriodEnd?.toISOString() ?? "changed"})`,
      );
    }
    await this.payments.upsertSubscription(
      payment.userId,
      {
        plan,
        status: "active",
        provider: "stripe",
        interval,
        providerCustomerId: idOf(session.customer) ?? row?.providerCustomerId ?? null,
        providerSubscriptionId: subscriptionId ?? row?.providerSubscriptionId ?? null,
        currentPeriodStart: now,
        currentPeriodEnd: addInterval(now, interval),
        trialEndsAt: null,
        cancelAtPeriodEnd: false,
        canceledAt: null,
        // What was remembered about an earlier subscription says nothing about this one.
        metadataPatch: { pastDueAt: undefined, stripeEventAt: undefined, stripePriceId: undefined, planFromPrice: undefined },
      },
      tx,
    );
  }

  /** The subscription row a Stripe object belongs to: by subscription id, then customer, then the user in its metadata. */
  private async rowFor(ids: { subscriptionId?: string | null; customerId?: string | null; userId?: string | null }): Promise<SubscriptionRow | null> {
    const conditions = [
      ids.subscriptionId ? eq(billingSubscriptions.providerSubscriptionId, ids.subscriptionId) : null,
      ids.customerId ? eq(billingSubscriptions.providerCustomerId, ids.customerId) : null,
      ids.userId ? eq(billingSubscriptions.userId, ids.userId) : null,
    ].filter((c) => c !== null);
    if (!conditions.length) return null;
    const rows = await db
      .select()
      .from(billingSubscriptions)
      .where(or(...conditions))
      .limit(5);
    return (
      rows.find((r) => ids.subscriptionId && r.providerSubscriptionId === ids.subscriptionId) ??
      rows.find((r) => ids.customerId && r.providerCustomerId === ids.customerId) ??
      rows.find((r) => ids.userId && r.userId === ids.userId) ??
      null
    );
  }

  private async onSubscription(config: BillingConfig, subscription: StripeObject, event: StripeEvent, now: Date) {
    const metadata = obj(subscription.metadata);
    const customerId = idOf(subscription.customer);
    const row = await this.rowFor({ subscriptionId: subscription.id, customerId, userId: str(metadata.userId) });
    let userId = row?.userId ?? null;
    if (!userId && str(metadata.userId)) {
      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, str(metadata.userId) as string))
        .limit(1);
      userId = user?.id ?? null;
    }
    if (!userId) {
      this.logger.warn(`${event.type} for ${subscription.id}: no matching user`);
      return;
    }
    const stripeStatus = str(subscription.status);
    const own = row?.providerSubscriptionId === subscription.id;
    if (!own) {
      // Another subscription of the same customer: its end says nothing about the saved plan, nor does anything else while that plan is running.
      const ended = event.type === "customer.subscription.deleted" || ENDED.includes(stripeStatus ?? "");
      if (ended || holdsCardSubscription(row) || holdsPrepaidPeriod(row, now)) {
        const message = `${event.type} for ${subscription.id} ignored: not the saved subscription of user ${userId}`;
        if (ended) this.logger.log(message);
        else this.logger.warn(`${message}, who may be charged twice`);
        return;
      }
    }
    // Events can arrive out of order: never let an older one undo a newer one.
    const lastEventAt = num(row?.metadata?.stripeEventAt);
    if (lastEventAt !== null && event.created < lastEventAt) return;

    const item = obj((obj(subscription.items).data as unknown[] | undefined)?.[0]);
    const price = priceOf(subscription);
    // The portal changes the price but not our metadata, which goes on naming the plan first bought.
    const priceId = str(price.id);
    const lastPriceId = own ? str(row?.metadata?.stripePriceId) : null;
    const previousPriceId = str(priceOf(event.data.previous_attributes ?? {}).id);
    const repriced = priceId !== null && [lastPriceId, previousPriceId].some((id) => id !== null && id !== priceId);
    const pricedPlan = taggedPlan(price) ?? (repriced ? planAtPrice(config.plans, price) : null);
    if (repriced && !pricedPlan) this.logger.warn(`${subscription.id} moved to price ${priceId}, which matches no plan; its plan is unchanged`);
    const planFromPrice = pricedPlan !== null || (own && row?.metadata?.planFromPrice === true);
    const plan = pricedPlan ?? (own && (repriced || planFromPrice) ? row.plan : (planOf(metadata.plan) ?? row?.plan ?? null));
    const remembered = { stripeEventAt: event.created, planFromPrice: planFromPrice || undefined, stripePriceId: priceId ?? lastPriceId ?? undefined };
    const interval = intervalOf(obj(price.recurring).interval) ?? intervalOf(metadata.interval) ?? row?.interval ?? null;
    const periodStart = fromUnix(subscription.current_period_start ?? item.current_period_start);
    const periodEnd = fromUnix(subscription.current_period_end ?? item.current_period_end);

    if (event.type === "customer.subscription.deleted") {
      await this.payments.upsertSubscription(userId, {
        ...(plan ? { plan } : {}),
        status: "canceled",
        provider: "stripe",
        providerCustomerId: customerId ?? row?.providerCustomerId ?? null,
        providerSubscriptionId: subscription.id,
        currentPeriodEnd: fromUnix(subscription.ended_at) ?? periodEnd ?? now,
        cancelAtPeriodEnd: false,
        canceledAt: fromUnix(subscription.canceled_at) ?? now,
        metadataPatch: remembered,
      });
      return;
    }
    // Not paid yet: remember the ids, change nothing else.
    if (stripeStatus === "incomplete") {
      await this.payments.upsertSubscription(
        userId,
        row
          ? { providerCustomerId: customerId ?? row.providerCustomerId, metadataPatch: { stripeEventAt: event.created } }
          : { plan: "free", status: "active", providerCustomerId: customerId, metadataPatch: { stripeEventAt: event.created } },
      );
      return;
    }
    const status: BillingStatus =
      stripeStatus === "active"
        ? "active"
        : stripeStatus === "trialing"
          ? "trialing"
          : stripeStatus === "past_due" || stripeStatus === "unpaid"
            ? "past_due"
            : stripeStatus === "canceled" || stripeStatus === "incomplete_expired" || stripeStatus === "paused"
              ? "canceled"
              : "active";
    await this.payments.upsertSubscription(userId, {
      ...(plan ? { plan } : {}),
      status,
      provider: "stripe",
      interval,
      providerCustomerId: customerId ?? row?.providerCustomerId ?? null,
      providerSubscriptionId: subscription.id,
      ...(periodStart ? { currentPeriodStart: periodStart } : {}),
      ...(periodEnd ? { currentPeriodEnd: periodEnd } : {}),
      trialEndsAt: status === "trialing" ? fromUnix(subscription.trial_end) : null,
      cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
      canceledAt:
        status === "canceled" ? (fromUnix(subscription.canceled_at) ?? now) : subscription.cancel_at_period_end === true ? (row?.canceledAt ?? now) : null,
      metadataPatch: {
        ...remembered,
        pastDueAt: status === "past_due" ? (str(row?.metadata?.pastDueAt) ?? now.toISOString()) : undefined,
      },
    });
  }

  private invoiceIds(invoice: StripeObject) {
    const parent = obj(obj(invoice.parent).subscription_details);
    const legacy = obj(invoice.subscription_details);
    const metadata = { ...obj(legacy.metadata), ...obj(parent.metadata) };
    return {
      subscriptionId: idOf(invoice.subscription) ?? idOf(parent.subscription),
      customerId: idOf(invoice.customer),
      userId: str(metadata.userId),
      plan: planOf(metadata.plan),
      interval: intervalOf(metadata.interval),
    };
  }

  /** A subscription event created after `event` was already handled: the saved status is newer. */
  private outdated(row: SubscriptionRow, event: StripeEvent) {
    const lastEventAt = num(row.metadata?.stripeEventAt);
    return lastEventAt !== null && event.created < lastEventAt;
  }

  private async onInvoicePaid(invoice: StripeObject, event: StripeEvent, now: Date) {
    const ids = this.invoiceIds(invoice);
    if (!ids.subscriptionId) return;
    const row = await this.rowFor(ids);
    if (!row) return;
    const line = obj((obj(invoice.lines).data as unknown[] | undefined)?.[0]);
    const period = obj(line.period);
    const periodStart = fromUnix(period.start);
    const periodEnd = fromUnix(period.end);
    const receiptUrl = str(invoice.hosted_invoice_url);
    const own = row.providerSubscriptionId === ids.subscriptionId;

    if (invoice.billing_reason === "subscription_create") {
      // The first payment is recorded from its checkout session; add the invoice link to it.
      if (receiptUrl) {
        await db
          .update(billingPayments)
          .set({ receiptUrl, updatedAt: new Date() })
          .where(and(eq(billingPayments.provider, "stripe"), eq(billingPayments.providerPaymentId, invoice.id)));
      }
    } else {
      const amount = num(invoice.amount_paid) ?? 0;
      if (amount > 0) {
        const payment = await this.payments.create({
          userId: row.userId,
          provider: "stripe",
          providerRef: invoice.id,
          providerPaymentId: idOf(invoice.payment_intent) ?? idOf(invoice.charge),
          purpose: "plan",
          plan: own ? row.plan : (ids.plan ?? row.plan),
          interval: own ? row.interval : (ids.interval ?? row.interval),
          amount,
          currency: str(invoice.currency) ?? "usd",
          status: "paid",
          paidAt: fromUnix(obj(invoice.status_transitions).paid_at) ?? now,
          receiptUrl,
          metadata: { billingReason: str(invoice.billing_reason) },
        });
        if (payment) await this.payments.sendReceipt(payment);
      }
    }
    // The money is recorded either way, but only the saved subscription, while it runs, decides the plan.
    if (!own || row.status === "canceled" || this.outdated(row, event)) return;
    const extend = periodEnd && (!row.currentPeriodEnd || periodEnd > row.currentPeriodEnd);
    await this.payments.upsertSubscription(row.userId, {
      status: "active",
      ...(extend ? { currentPeriodEnd: periodEnd, ...(periodStart ? { currentPeriodStart: periodStart } : {}) } : {}),
      metadataPatch: { pastDueAt: undefined, failedInvoiceNotified: undefined },
    });
  }

  private async onInvoiceFailed(config: BillingConfig, invoice: StripeObject, event: StripeEvent, now: Date) {
    const ids = this.invoiceIds(invoice);
    const row = await this.rowFor(ids);
    if (!row || !ids.subscriptionId || row.providerSubscriptionId !== ids.subscriptionId || row.status === "canceled") return;
    // Stripe retries deliveries for days: the invoice may have been paid, or the subscription settled, since this was sent.
    if (row.status !== "past_due" && this.outdated(row, event)) return;
    const paid = await db.$count(
      billingPayments,
      and(
        eq(billingPayments.provider, "stripe"),
        eq(billingPayments.status, "paid"),
        or(eq(billingPayments.providerRef, invoice.id), eq(billingPayments.providerPaymentId, invoice.id)),
      ),
    );
    if (paid > 0) return;
    const alreadyNotified = row.metadata?.failedInvoiceNotified === invoice.id;
    await this.payments.upsertSubscription(row.userId, {
      status: "past_due",
      metadataPatch: { pastDueAt: str(row.metadata?.pastDueAt) ?? now.toISOString(), failedInvoiceNotified: invoice.id },
    });
    if (alreadyNotified) return;
    const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, row.userId)).limit(1);
    if (!user) return;
    const planName = config.plans[row.plan]?.name ?? row.plan;
    const locale = await localeForUser(row.userId);
    await sendEmail({
      to: user.email,
      locale,
      subject: pick(locale, { en: "Your payment didn't go through", ar: "لم تنجح عملية الدفع" }),
      heading: pick(locale, { en: "We couldn't take your payment", ar: "لم نتمكن من أخذ المبلغ من بطاقتك" }),
      paragraphs: [
        pick(locale, {
          en: `The renewal of your ${planName} plan failed. Your plan keeps working for 7 more days while you update your card.`,
          ar: `لم تتجدد باقة ${planName}. ستبقى تعمل 7 أيام أخرى حتى تغيّر بطاقتك أو تصحّح بياناتها.`,
        }),
        pick(locale, {
          en: "Stripe will try again automatically; you can also update your payment method now.",
          ar: "سنحاول مرة أخرى تلقائياً عبر Stripe، ويمكنك أيضاً تغيير طريقة الدفع الآن.",
        }),
      ],
      action: { label: pick(locale, { en: "Update payment method", ar: "تغيير طريقة الدفع" }), url: appLink("/settings/billing") },
      footnote: pick(locale, {
        en: `Sent by ${new URL(env.APP_URL).host} because a payment for your plan failed.`,
        ar: `أُرسلت من ${new URL(env.APP_URL).host} لأن دفع ثمن باقتك لم ينجح.`,
      }),
    });
  }
}
