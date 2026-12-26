"use client";

import { latinDigitsLocale } from "@financeos/core";
import { Building2, Check, CreditCard, ExternalLink, HardDrive, Receipt, Sparkles, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Callout, Segmented } from "@/components/ai/shared";
import { useApp } from "@/components/app/app-context";
import { EmptyNote, ProgressBar, type Tone } from "@/components/app/blocks";
import { OptionSelect } from "@/components/planning/shared";
import { SettingsCard } from "@/components/settings/settings-page";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { BillingInterval, BillingOverview, BillingPaymentView, CheckoutInput, PublicPlan } from "@/lib/api/types/billing";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { serverCopy } from "@/lib/server-copy";
import { toast } from "@/lib/toast";
import { dateText, intlLocale, paymentStatusLabel } from "./labels";
import { type CheckoutProvider, cardLapsed, firstProvider, isPrepaid, prepaidBlock } from "./plan-choice";

type T = ReturnType<typeof useLocale>["t"];

const STATUS_VARIANT: Record<string, "success" | "info" | "warning" | "error" | "secondary"> = {
  active: "success",
  trialing: "info",
  past_due: "error",
  canceled: "warning",
  expired: "secondary",
};

export function statusLabel(status: string, t: T): string {
  switch (status) {
    case "active":
      return t("billingUi.status.active");
    case "trialing":
      return t("billingUi.status.trial");
    case "past_due":
      return t("billingUi.status.pastDue");
    case "canceled":
      return t("billingUi.status.canceled");
    case "expired":
      return t("billingUi.status.expired");
    default:
      return status;
  }
}

export function providerLabel(provider: string, t: T): string | null {
  switch (provider) {
    case "stripe":
      return t("billingUi.provider.stripe");
    case "sslcommerz":
      return t("billingUi.provider.sslcommerz");
    case "manual":
      return t("billingUi.provider.manual");
    default:
      return null;
  }
}

function Meter({
  icon: Icon,
  label,
  used,
  limit,
  format,
  href,
  hint,
}: {
  icon: typeof Building2;
  label: string;
  used: number;
  limit: number | null;
  format: (n: number) => string;
  href?: string;
  hint?: ReactNode;
}) {
  const { t } = useLocale();
  const pct = limit ? (used / limit) * 100 : 0;
  const tone: Tone = limit === null ? "default" : pct >= 100 ? "danger" : pct >= 80 ? "warn" : "good";
  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <Icon className="size-3.5" aria-hidden />
          {label}
        </span>
        <span className="font-medium tabular-nums">
          <bdi>{format(used)}</bdi>
          <span className="font-normal text-muted-foreground"> / {limit === null ? t("billingUi.view.unlimited") : <bdi>{format(limit)}</bdi>}</span>
        </span>
      </div>
      {limit !== null && <ProgressBar value={pct} tone={tone} className="mt-2" />}
      {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  const className = "block rounded-lg border border-border px-3 py-2.5";
  return href ? (
    <Link href={href} className={cn(className, "transition-colors hover:bg-accent/40")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function paymentItem(payment: BillingPaymentView, plans: PublicPlan[], t: T, locale: Locale) {
  if (payment.purpose === "credits") return t("billingUi.view.creditsItem", { count: (payment.credits ?? 0).toLocaleString(intlLocale(locale)) });
  const name = plans.find((p) => p.id === payment.plan)?.name ?? payment.plan ?? t("billingUi.view.planFallback");
  if (!payment.interval) return name;
  return t("billingUi.view.planPeriod", { plan: name, period: payment.interval === "year" ? t("billingUi.period.yearly") : t("billingUi.period.monthly") });
}

/**
 * Plan & billing: the plan in effect (trial, renewal, payment problems),
 * what it allows and how much is used, the plans and credit packs to buy,
 * and every payment with its receipt.
 */
export function BillingView({ overview, checkout }: { overview: BillingOverview; checkout?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { money } = useApp();
  const { t, locale } = useLocale();
  const ready: CheckoutProvider[] = (["stripe", "sslcommerz"] as const).filter((p) => overview.providers[p]);
  const [provider, setProvider] = useState<CheckoutProvider | null>(() => firstProvider(ready, overview));
  const [interval, setBillingInterval] = useState<BillingInterval>(overview.interval ?? "month");
  const preferred = (p: CheckoutProvider | null) => {
    const wanted = p === "sslcommerz" ? "BDT" : "USD";
    return overview.currencies.includes(wanted) ? wanted : (overview.currencies[0] ?? wanted);
  };
  const [currency, setCurrency] = useState(() => preferred(firstProvider(ready, overview)));
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const numbers = intlLocale(locale);

  const refreshTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Coming back from a checkout page.
  useEffect(() => {
    if (!checkout) return;
    if (checkout === "success") toast.success(t("billingUi.view.checkoutSuccess"), { description: t("billingUi.view.checkoutSuccessHint") });
    else if (checkout === "failed") toast.error(t("billingUi.view.checkoutFailed"), { description: t("billingUi.view.checkoutFailedHint") });
    else if (checkout === "canceled") toast.info(t("billingUi.view.checkoutCanceled"));
    router.replace(pathname);
    // Not cleared by this effect's cleanup: the replace above changes `checkout`, which would cancel the refresh.
    if (checkout === "success") refreshTimer.current = setTimeout(() => router.refresh(), 3000);
  }, [checkout, pathname, router, t]);
  useEffect(() => () => clearTimeout(refreshTimer.current), []);

  const start = async (key: string, input: CheckoutInput) => {
    setBusy(key);
    try {
      const { url } = await clientApi<{ url: string }>("/billing/checkout", { method: "POST", body: input });
      window.location.href = url;
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(null);
    }
  };

  const action = async (key: "portal" | "cancel" | "resume") => {
    setBusy(key);
    try {
      if (key === "portal") {
        const { url } = await clientApi<{ url: string }>("/billing/portal", { method: "POST" });
        window.location.href = url;
        return;
      }
      await clientApi(`/billing/${key}`, { method: "POST" });
      toast.success(key === "cancel" ? t("billingUi.view.cancelDone") : t("billingUi.view.resumeDone"));
      setConfirmCancel(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
    setBusy(null);
  };

  const pricedCurrencies = useMemo(
    () => overview.currencies.filter((c) => overview.plans.some((p) => p.prices.some((price) => price.currency === c && price.interval === interval))),
    [overview.currencies, overview.plans, interval],
  );

  if (!overview.enabled) {
    return (
      <>
        <SettingsCard title={t("billingUi.view.unlimitedTitle")} description={t("billingUi.view.unlimitedSubtitle")}>
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Check className="size-4" aria-hidden />
            </span>
            <p className="text-sm text-muted-foreground">
              {t("billingUi.view.unlimitedBody")}{" "}
              <Link href="/settings/ai" className="underline underline-offset-2 hover:text-foreground">
                {t("billingUi.view.unlimitedLink")}
              </Link>
              .
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Meter
              icon={Building2}
              label={t("billingUi.view.meterWorkspaces")}
              used={overview.usage.workspacesOwned}
              limit={null}
              format={(n) => n.toLocaleString(latinDigitsLocale(numbers))}
              href="/settings/workspace"
            />
            <Meter icon={HardDrive} label={t("billingUi.view.meterFiles")} used={overview.usage.storageBytes} limit={null} format={formatBytes} />
          </div>
        </SettingsCard>
        {overview.payments.length > 0 && <Payments payments={overview.payments} plans={overview.plans} money={money} />}
      </>
    );
  }

  const onPaidPlan = overview.plan !== "free" && overview.plan !== "unlimited";
  const status = overview.status;
  const credits = overview.usage.credits;
  const canCheckout = ready.length > 0 && provider !== null;
  const prepaid = isPrepaid(overview);
  const lapsed = cardLapsed(overview);
  // Transfers and SSLCommerz add to prepaid time; a card plan can only start after it.
  const canAddTime = overview.providers.sslcommerz || overview.providers.manual;
  // A live card subscription is changed or cancelled in Stripe's billing portal, not by a second checkout.
  const cardSubscription = overview.hasStripeSubscription && onPaidPlan && overview.status !== "canceled" && overview.status !== "trialing";
  const trialDays = overview.trial.daysLeft ?? 0;

  return (
    <>
      <SettingsCard
        title={t("billingUi.view.planTitle")}
        description={t("billingUi.view.planDescription")}
        footer={
          onPaidPlan && overview.status !== "trialing" ? (
            <>
              {overview.hasStripeSubscription && (
                <Button size="sm" variant="outline" loading={busy === "portal"} onClick={() => void action("portal")}>
                  <ExternalLink aria-hidden /> {t("billingUi.view.manageBilling")}
                </Button>
              )}
              {overview.cancelAtPeriodEnd ? (
                <Button size="sm" loading={busy === "resume"} onClick={() => void action("resume")}>
                  {t("billingUi.view.keepPlan")}
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>
                  {prepaid ? t("billingUi.view.dontRenew") : t("billingUi.view.cancelPlan")}
                </Button>
              )}
            </>
          ) : lapsed ? (
            <Button size="sm" variant="outline" loading={busy === "portal"} onClick={() => void action("portal")}>
              <ExternalLink aria-hidden /> {t("billingUi.view.manageBilling")}
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-base font-semibold">
              {overview.planName}
              <Badge variant={STATUS_VARIANT[status] ?? "secondary"}>{statusLabel(status, t)}</Badge>
            </p>
            <p className="text-xs text-muted-foreground">
              {overview.trial.active
                ? t("billingUi.view.trialUntil", { date: dateText(overview.trial.endsAt, locale) })
                : onPaidPlan
                  ? [
                      overview.interval ? (overview.interval === "year" ? t("billingUi.period.yearly") : t("billingUi.period.monthly")) : null,
                      overview.provider ? providerLabel(overview.provider, t) : null,
                      overview.currentPeriodEnd
                        ? overview.cancelAtPeriodEnd || overview.status === "canceled" || prepaid
                          ? t("billingUi.view.paidThrough", { date: dateText(overview.currentPeriodEnd, locale) })
                          : t("billingUi.view.renewsOn", { date: dateText(overview.currentPeriodEnd, locale) })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : t("billingUi.view.freePlan")}
            </p>
          </div>
        </div>

        {overview.trial.active && (
          <Callout
            tone="info"
            title={t(trialDays === 1 ? "billingUi.view.trialDaysOne" : "billingUi.view.trialDaysMany", { count: trialDays, plan: overview.planName })}
          >
            {t("billingUi.view.trialEnds")}
          </Callout>
        )}
        {overview.status === "past_due" && (
          <Callout
            tone="danger"
            title={t("billingUi.view.paymentFailed")}
            action={
              overview.hasStripeSubscription ? (
                <Button size="xs" variant="outline" loading={busy === "portal"} onClick={() => void action("portal")}>
                  {t("billingUi.view.updateCard")}
                </Button>
              ) : undefined
            }
          >
            {t("billingUi.view.paymentFailedBody", { date: dateText(overview.graceEndsAt, locale) })}
          </Callout>
        )}
        {lapsed && (
          <Callout
            tone="danger"
            title={t("billingUi.view.paymentFailed")}
            action={
              <Button size="xs" variant="outline" loading={busy === "portal"} onClick={() => void action("portal")}>
                {t("billingUi.view.updateCard")}
              </Button>
            }
          >
            {t("billingUi.view.cardLapsedBody")}
          </Callout>
        )}
        {overview.cancelAtPeriodEnd && onPaidPlan && (
          <Callout tone="warn" title={t("billingUi.view.endsOn", { date: dateText(overview.currentPeriodEnd, locale) })}>
            {t("billingUi.view.notRenewing")}
          </Callout>
        )}
        {onPaidPlan && prepaid && !overview.cancelAtPeriodEnd && overview.currentPeriodEnd && (
          <p className="text-xs text-muted-foreground">
            {t(canAddTime ? "billingUi.view.prepaidNote" : "billingUi.view.prepaidCardNote", { date: dateText(overview.currentPeriodEnd, locale) })}
          </p>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <Meter
            icon={Building2}
            label={t("billingUi.view.meterWorkspaces")}
            used={overview.usage.workspacesOwned}
            limit={overview.limits.workspaces}
            format={(n) => n.toLocaleString(latinDigitsLocale(numbers))}
            href="/settings/workspace"
            hint={
              overview.limits.membersPerWorkspace !== null
                ? t("billingUi.view.peopleEach", { count: overview.limits.membersPerWorkspace })
                : t("billingUi.view.unlimitedPeople")
            }
          />
          <Meter
            icon={HardDrive}
            label={t("billingUi.view.meterFilesAll")}
            used={overview.usage.storageBytes}
            limit={overview.limits.storageBytes}
            format={formatBytes}
          />
          {credits && (
            <Meter
              icon={Sparkles}
              label={t("billingUi.view.meterCredits")}
              used={credits.usedThisPeriod}
              limit={credits.allowance}
              format={(n) => n.toLocaleString(latinDigitsLocale(numbers))}
              href="/settings/ai"
              hint={t("billingUi.view.renews", { date: dateText(credits.periodEnd, locale) })}
            />
          )}
          {credits && (
            <Meter
              icon={Wallet}
              label={t("billingUi.view.meterBought")}
              used={Math.max(0, credits.balance)}
              limit={null}
              format={(n) => n.toLocaleString(latinDigitsLocale(numbers))}
              hint={t("billingUi.view.boughtHint")}
            />
          )}
        </div>
      </SettingsCard>

      <SettingsCard title={t("billingUi.view.plansTitle")} description={t("billingUi.view.plansDescription")}>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label={t("billingUi.view.billingPeriod")}
            value={interval}
            onChange={setBillingInterval}
            items={[
              { value: "month", label: t("billingUi.period.monthly") },
              { value: "year", label: t("billingUi.period.yearly") },
            ]}
          />
          {pricedCurrencies.length > 1 && (
            <OptionSelect
              size="sm"
              className="w-28"
              value={currency}
              onChange={setCurrency}
              placeholder={t("billingUi.view.currency")}
              options={pricedCurrencies.map((c) => ({ value: c, label: c }))}
            />
          )}
          {ready.length > 1 && (
            <OptionSelect
              size="sm"
              className="w-64"
              value={provider}
              onChange={(value) => {
                const next = value as CheckoutProvider;
                setProvider(next);
                setCurrency(preferred(next));
              }}
              placeholder={t("billingUi.view.payWith")}
              options={ready.map((p) => ({ value: p, label: providerLabel(p, t) ?? p }))}
            />
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {overview.plans.map((plan) => {
            const price = plan.prices.find((p) => p.interval === interval && p.currency === currency);
            const current = overview.plan === plan.id && (plan.id === "free" || overview.status !== "trialing");
            return (
              <div key={plan.id} className={cn("flex flex-col gap-3 rounded-xl border p-4", current ? "border-primary/60 bg-primary/3" : "border-border")}>
                <div>
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {plan.name}
                    {current && <Badge variant="outline">{t("billingUi.view.current")}</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">{serverCopy(plan.tagline, locale)}</p>
                </div>
                <p className="text-2xl font-semibold tabular-nums">
                  {plan.id === "free"
                    ? money(0, currency, { trimZeroFraction: true })
                    : price
                      ? money(price.amount, currency, { trimZeroFraction: true })
                      : "—"}
                  <span className="text-xs font-normal text-muted-foreground">
                    {plan.id === "free" ? t("billingUi.period.forever") : interval === "year" ? t("billingUi.period.perYear") : t("billingUi.period.perMonth")}
                  </span>
                </p>
                <ul className="flex-1 space-y-1.5 text-xs">
                  {plan.highlights.map((line) => (
                    <li key={line} className="flex items-start gap-1.5">
                      <Check className="mt-0.5 size-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                      {serverCopy(line, locale)}
                    </li>
                  ))}
                </ul>
                {plan.id !== "free" &&
                  (current && !prepaid ? (
                    <Button size="sm" variant="outline" disabled>
                      {t("billingUi.view.yourPlan")}
                    </Button>
                  ) : cardSubscription ? (
                    <Button size="sm" variant="outline" loading={busy === "portal"} onClick={() => void action("portal")}>
                      {t("billingUi.view.changeInPortal")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant={current ? "outline" : "default"}
                      disabled={!canCheckout || !price || prepaidBlock(overview, plan.id, provider) !== null}
                      loading={busy === `plan-${plan.id}`}
                      onClick={() =>
                        provider && void start(`plan-${plan.id}`, { purpose: "plan", plan: plan.id as "pro" | "business", interval, provider, currency })
                      }
                    >
                      {!price
                        ? t("billingUi.view.notOffered", { currency })
                        : current
                          ? t("billingUi.view.payForAnother")
                          : overview.plan === "business" && plan.id === "pro"
                            ? t("billingUi.view.switchToPro")
                            : t("billingUi.view.upgradeTo", { name: plan.name })}
                    </Button>
                  ))}
              </div>
            );
          })}
        </div>
        {canCheckout && prepaid && (
          <p className="text-xs text-muted-foreground">
            {prepaidBlock(overview, overview.plan, provider) === "open"
              ? t("billingUi.view.prepaidOpen")
              : t(provider === "stripe" ? "billingUi.view.prepaidCardWait" : "billingUi.view.prepaidSwitchWait", {
                  date: dateText(overview.currentPeriodEnd, locale),
                })}
          </p>
        )}
        {!canCheckout && (
          <p className="text-xs text-muted-foreground">
            {overview.manualInstructions ? t("billingUi.view.onlineUnavailableManual") : t("billingUi.view.onlineUnavailable")}
          </p>
        )}
      </SettingsCard>

      {overview.creditPacks.length > 0 && (
        <SettingsCard title={t("billingUi.view.creditsTitle")} description={t("billingUi.view.creditsDescription")}>
          <div className="grid gap-2 sm:grid-cols-2">
            {overview.creditPacks.map((pack) => {
              const price = pack.prices.find((p) => p.currency === currency) ?? pack.prices[0];
              return (
                <div key={pack.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium tabular-nums">
                      {t("billingUi.view.creditsCount", { count: pack.credits.toLocaleString(latinDigitsLocale(numbers)) })}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {price ? money(price.amount, price.currency, { trimZeroFraction: true }) : "—"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canCheckout || !price}
                    loading={busy === `pack-${pack.id}`}
                    onClick={() =>
                      provider && price && void start(`pack-${pack.id}`, { purpose: "credits", packId: pack.id, provider, currency: price.currency })
                    }
                  >
                    {t("billingUi.view.buy")}
                  </Button>
                </div>
              );
            })}
          </div>
        </SettingsCard>
      )}

      {overview.manualInstructions && (
        <SettingsCard title={t("billingUi.view.transferTitle")} description={t("billingUi.view.transferDescription")}>
          <p className="whitespace-pre-line rounded-lg bg-muted/50 px-3 py-2.5 text-sm">{overview.manualInstructions}</p>
          <p className="text-xs text-muted-foreground">{t("billingUi.view.transferReference")}</p>
        </SettingsCard>
      )}

      <Payments payments={overview.payments} plans={overview.plans} money={money} />

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{prepaid ? t("billingUi.view.stopRenewalTitle") : t("billingUi.view.cancelTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("billingUi.view.cancelBody", { plan: overview.planName, date: dateText(overview.currentPeriodEnd, locale) })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{t("billingUi.view.keepPlanButton")}</AlertDialogClose>
            <Button variant="destructive" loading={busy === "cancel"} onClick={() => void action("cancel")}>
              {prepaid ? t("billingUi.view.dontRenew") : t("billingUi.view.cancelAtEnd")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  );
}

function Payments({ payments, plans, money }: { payments: BillingPaymentView[]; plans: PublicPlan[]; money: ReturnType<typeof useApp>["money"] }) {
  const { t, locale } = useLocale();
  return (
    <SettingsCard title={t("billingUi.view.paymentsTitle")} description={t("billingUi.view.paymentsDescription")}>
      {payments.length ? (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{t("billingUi.view.colDate")}</th>
                <th>{t("billingUi.view.colItem")}</th>
                <th>{t("billingUi.view.colPaidWith")}</th>
                <th className="text-end!">{t("billingUi.view.colAmount")}</th>
                <th>{t("billingUi.view.colStatus")}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-border [&>tr>td]:px-3 [&>tr>td]:py-2">
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td className="whitespace-nowrap">{dateText(payment.paidAt ?? payment.createdAt, locale)}</td>
                  <td>{paymentItem(payment, plans, t, locale)}</td>
                  <td className="text-muted-foreground">
                    {payment.provider === "manual"
                      ? t("billingUi.provider.transfer")
                      : payment.provider === "stripe"
                        ? t("billingUi.provider.card")
                        : t("billingUi.provider.sslcommerzShort")}
                  </td>
                  <td className="text-end tabular-nums">{money(payment.amount, payment.currency)}</td>
                  <td>
                    <Badge variant={payment.status === "paid" ? "success" : payment.status === "pending" ? "info" : "secondary"}>
                      {paymentStatusLabel(payment.status, t)}
                    </Badge>
                  </td>
                  <td className="text-end">
                    {payment.receiptUrl ? (
                      <a
                        href={payment.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs underline underline-offset-2"
                      >
                        <Receipt className="size-3" aria-hidden /> {t("billingUi.view.receipt")}
                      </a>
                    ) : payment.status === "paid" ? (
                      <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                        {payment.providerRef.slice(0, 18)}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyNote>
          <span className="inline-flex items-center gap-1.5">
            <CreditCard className="size-3.5" aria-hidden /> {t("billingUi.view.paymentsEmpty")}
          </span>
        </EmptyNote>
      )}
    </SettingsCard>
  );
}
