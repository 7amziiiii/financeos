"use client";

import { latinDigitsLocale, parseMoneyInput } from "@financeos/core";
import { CalendarClock, Coins, CreditCard, Search, Sparkles, TrendingUp, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EmptyNote, Section, StatCard } from "@/components/app/blocks";
import { OptionSelect } from "@/components/planning/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { AdminBillingPayment, AdminBillingSummary, AdminBillingUser, AdminCreditsInput, AdminPlanInput, PlanId } from "@/lib/api/types/billing";
import { money } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { AdminTable } from "../admin/admin-page";
import { providerLabel, statusLabel } from "./billing-view";
import { dateText, intlLocale, paymentStatusLabel, typedDigits } from "./labels";

type T = ReturnType<typeof useLocale>["t"];

// Plan names are product names: they stay as written.
const PLAN_NAMES: Record<PlanId, string> = { free: "Free", pro: "Pro", business: "Business" };
const STATUS_VARIANT: Record<string, "success" | "info" | "warning" | "error" | "secondary"> = {
  active: "success",
  trialing: "info",
  past_due: "error",
  canceled: "warning",
  expired: "secondary",
};

const amounts = (rows: Array<{ currency: string; amount: number }>) =>
  rows.length ? rows.map((r) => money(r.amount, r.currency, { trimZeroFraction: true })).join(" · ") : "—";

export function AdminBillingSummaryCards({ summary }: { summary: AdminBillingSummary }) {
  const { t, locale } = useLocale();
  const numbers = intlLocale(locale);
  const paid = summary.subscriptions.pro + summary.subscriptions.business;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <StatCard
        icon={Users}
        label={t("billingUi.people.summaryPaying")}
        value={paid.toLocaleString(latinDigitsLocale(numbers))}
        hint={t("billingUi.people.paidSplit", { pro: summary.subscriptions.pro, business: summary.subscriptions.business })}
        tone="good"
      />
      <StatCard
        icon={CalendarClock}
        label={t("billingUi.people.summaryTrials")}
        value={summary.subscriptions.trialing.toLocaleString(latinDigitsLocale(numbers))}
        hint={t("billingUi.people.onFree", { count: summary.subscriptions.free.toLocaleString(latinDigitsLocale(numbers)) })}
        tone="info"
      />
      <StatCard
        icon={TrendingUp}
        label={t("billingUi.people.mrr")}
        value={amounts(summary.mrr)}
        hint={summary.subscriptions.pastDue ? t("billingUi.people.pastDue", { count: summary.subscriptions.pastDue }) : t("billingUi.people.yearlyHint")}
      />
      <StatCard
        icon={CreditCard}
        label={t("billingUi.people.revenue")}
        value={amounts(summary.revenue30d)}
        hint={t("billingUi.people.paymentsCount", { count: summary.revenue30d.reduce((n, r) => n + r.payments, 0) })}
      />
      <StatCard
        icon={Sparkles}
        label={t("billingUi.people.aiCredits")}
        value={summary.credits30d.used.toLocaleString(latinDigitsLocale(numbers))}
        hint={t("billingUi.people.creditsFlow", {
          sold: summary.credits30d.sold.toLocaleString(latinDigitsLocale(numbers)),
          granted: summary.credits30d.granted.toLocaleString(latinDigitsLocale(numbers)),
        })}
      />
    </div>
  );
}

function ManualPayment({
  on,
  setOn,
  amount,
  setAmount,
  currency,
  setCurrency,
  reference,
  setReference,
}: {
  on: boolean;
  setOn: (v: boolean) => void;
  amount: string;
  setAmount: (v: string) => void;
  currency: string;
  setCurrency: (v: string) => void;
  reference: string;
  setReference: (v: string) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          {t("billingUi.people.recordPayment")}
          <span className="block text-xs text-muted-foreground">{t("billingUi.people.recordPaymentHint")}</span>
        </span>
        <Switch checked={on} onCheckedChange={setOn} />
      </label>
      {on && (
        <div className="grid grid-cols-[5rem_1fr] gap-2">
          <Input aria-label={t("billingUi.people.currencyAria")} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
          <Input
            aria-label={t("billingUi.people.amountAria")}
            inputMode="decimal"
            placeholder="600"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Input
            className="col-span-2"
            aria-label={t("billingUi.people.referenceAria")}
            placeholder={t("billingUi.people.referencePlaceholder")}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </div>
      )}
    </div>
  );
}

function paymentFrom(on: boolean, amount: string, currency: string, reference: string, t: T) {
  if (!on) return null;
  const code = currency.trim().toUpperCase();
  const minor = /^[A-Z]{3}$/.test(code) ? parseMoneyInput(typedDigits(amount), code) : null;
  if (minor === null || minor <= 0) throw new Error(t("billingUi.people.errAmount"));
  if (!reference.trim()) throw new Error(t("billingUi.people.errReference"));
  return { amount: minor, currency: code, reference: reference.trim() };
}

function PlanDialog({ user, onClose }: { user: AdminBillingUser | null; onClose: (changed: boolean) => void }) {
  const { t } = useLocale();
  const [plan, setPlan] = useState<PlanId>("pro");
  const [status, setStatus] = useState<"active" | "trialing" | "canceled">("active");
  const [interval, setBillingPeriod] = useState<"none" | "month" | "year">("month");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const [paid, setPaid] = useState(false);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setPlan(user.plan === "free" ? "pro" : user.plan);
    setStatus("active");
    setBillingPeriod("month");
    const next = new Date();
    next.setUTCMonth(next.getUTCMonth() + 1);
    setUntil(next.toISOString().slice(0, 10));
    setNote("");
    setPaid(false);
    setAmount("");
    setReference("");
  }, [user]);

  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const body: AdminPlanInput = {
        plan,
        status,
        interval: interval === "none" ? null : interval,
        periodEnd: until ? new Date(`${until}T23:59:59Z`).toISOString() : null,
        note: note.trim() || null,
        payment: paymentFrom(paid, amount, currency, reference, t),
      };
      await clientApi(`/admin/billing/users/${encodeURIComponent(user.id)}/plan`, { method: "POST", body });
      toast.success(t("billingUi.people.planSaved", { email: user.email, plan: PLAN_NAMES[plan] }));
      onClose(true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose(false)}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("billingUi.people.setPlanTitle")}</DialogTitle>
          <DialogDescription>{t("billingUi.people.setPlanDescription", { email: user?.email ?? "" })}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">{t("billingUi.people.planLabel")}</Label>
              <OptionSelect
                value={plan}
                onChange={(v) => setPlan(v as PlanId)}
                placeholder={t("billingUi.people.planLabel")}
                options={(["free", "pro", "business"] as const).map((id) => ({ value: id, label: PLAN_NAMES[id] }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("billingUi.people.statusLabel")}</Label>
              <OptionSelect
                value={status}
                onChange={(v) => setStatus(v as typeof status)}
                placeholder={t("billingUi.people.statusLabel")}
                options={[
                  { value: "active", label: t("billingUi.people.statusActive") },
                  { value: "trialing", label: t("billingUi.people.statusTrial") },
                  { value: "canceled", label: t("billingUi.people.statusCanceled") },
                ]}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("billingUi.people.untilLabel")}</Label>
              <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
              <p className="text-[11px] text-muted-foreground">{t("billingUi.people.untilHint")}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("billingUi.people.periodLabel")}</Label>
              <OptionSelect
                value={interval}
                onChange={(v) => setBillingPeriod(v as typeof interval)}
                placeholder={t("billingUi.people.periodLabel")}
                options={[
                  { value: "month", label: t("billingUi.people.periodMonthly") },
                  { value: "year", label: t("billingUi.people.periodYearly") },
                  { value: "none", label: t("billingUi.people.periodNone") },
                ]}
              />
            </div>
          </div>
          <ManualPayment
            on={paid}
            setOn={setPaid}
            amount={amount}
            setAmount={setAmount}
            currency={currency}
            setCurrency={setCurrency}
            reference={reference}
            setReference={setReference}
          />
          <div className="space-y-1">
            <Label className="text-xs">{t("billingUi.people.noteLabel")}</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("billingUi.people.whyPlaceholder")} />
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onClose(false)}>
            {t("common.actions.cancel")}
          </Button>
          <Button size="sm" loading={busy} onClick={() => void save()}>
            {t("billingUi.people.setPlanButton")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function CreditsDialog({ user, onClose }: { user: AdminBillingUser | null; onClose: (changed: boolean) => void }) {
  const { t, locale } = useLocale();
  const numbers = intlLocale(locale);
  const [credits, setCredits] = useState("500");
  const [note, setNote] = useState("");
  const [paid, setPaid] = useState(false);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setCredits("500");
    setNote("");
    setPaid(false);
    setAmount("");
    setReference("");
  }, [user]);

  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const value = Number(typedDigits(credits).replace(/,/g, ""));
      if (!Number.isInteger(value) || value === 0) throw new Error(t("billingUi.people.creditsWhole"));
      if (note.trim().length < 2) throw new Error(t("billingUi.people.creditsNoteMissing"));
      const body: AdminCreditsInput = { credits: value, note: note.trim(), payment: paymentFrom(paid, amount, currency, reference, t) };
      await clientApi(`/admin/billing/users/${encodeURIComponent(user.id)}/credits`, { method: "POST", body });
      const count = Math.abs(value).toLocaleString(latinDigitsLocale(numbers));
      toast.success(value > 0 ? t("billingUi.people.creditsAdded", { count }) : t("billingUi.people.creditsRemoved", { count }));
      onClose(true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const balance = user?.credits
    ? t("billingUi.people.balanceNow", {
        bought: user.credits.balance.toLocaleString(latinDigitsLocale(numbers)),
        left: user.credits.remainingAllowance.toLocaleString(latinDigitsLocale(numbers)),
      })
    : t("billingUi.people.billingOff");

  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose(false)}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("billingUi.people.addCreditsTitle")}</DialogTitle>
          <DialogDescription>{t("billingUi.people.addCreditsDescription", { email: user?.email ?? "", balance })}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">{t("billingUi.people.creditsLabel")}</Label>
            <Input inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value)} />
            <p className="text-[11px] text-muted-foreground">{t("billingUi.people.creditsHint")}</p>
          </div>
          <ManualPayment
            on={paid}
            setOn={setPaid}
            amount={amount}
            setAmount={setAmount}
            currency={currency}
            setCurrency={setCurrency}
            reference={reference}
            setReference={setReference}
          />
          <div className="space-y-1">
            <Label className="text-xs">{t("billingUi.people.noteLabel")}</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("billingUi.people.creditsNotePlaceholder")} />
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onClose(false)}>
            {t("common.actions.cancel")}
          </Button>
          <Button size="sm" loading={busy} onClick={() => void save()}>
            {t("common.actions.save")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

/** The people on the installation with their plan and credits, and what they paid. */
export function AdminBillingPeople({
  users: initialUsers,
  payments,
  enabled,
}: {
  users: AdminBillingUser[];
  payments: AdminBillingPayment[];
  enabled: boolean;
}) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const numbers = intlLocale(locale);
  const [q, setQ] = useState("");
  const [users, setUsers] = useState(initialUsers);
  const [planFor, setPlanFor] = useState<AdminBillingUser | null>(null);
  const [creditsFor, setCreditsFor] = useState<AdminBillingUser | null>(null);
  const first = useRef(true);

  // A page refresh brings the unfiltered list; keep the results of a search that is still typed in.
  const searching = useRef(false);
  searching.current = q.trim() !== "";
  useEffect(() => {
    if (!searching.current) setUsers(initialUsers);
  }, [initialUsers]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      clientApi<AdminBillingUser[]>("/admin/billing/users", { query: { q: q.trim() || undefined }, signal: controller.signal })
        .then(setUsers)
        .catch((error) => {
          if (!controller.signal.aborted) toast.error(errorMessage(error));
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const refresh = async (changed: boolean) => {
    setPlanFor(null);
    setCreditsFor(null);
    if (!changed) return;
    setUsers(await clientApi<AdminBillingUser[]>("/admin/billing/users", { query: { q: q.trim() || undefined } }));
    router.refresh();
  };

  return (
    <>
      <Section
        title={t("billingUi.people.peopleTitle")}
        hint={enabled ? t("billingUi.people.peopleHintOn") : t("billingUi.people.peopleHintOff")}
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input className="h-8 w-56 ps-8" placeholder={t("billingUi.people.searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        }
      >
        <AdminTable
          headers={[
            t("billingUi.people.colPerson"),
            t("billingUi.people.colPlan"),
            t("billingUi.people.colUntil"),
            t("billingUi.people.colWorkspaces"),
            { label: t("billingUi.people.colCredits"), align: "right" },
            "",
          ]}
          empty={users.length ? undefined : <EmptyNote>{q ? t("billingUi.people.emptySearch", { q }) : t("billingUi.people.emptyPeople")}</EmptyNote>}
        >
          {users.map((user) => (
            <tr key={user.id}>
              <td>
                <p className="font-medium">{user.name}</p>
                <p dir="ltr" className="text-start text-xs text-muted-foreground rtl:text-right">
                  {user.email}
                </p>
              </td>
              <td>
                <span className="flex flex-wrap items-center gap-1.5">
                  {PLAN_NAMES[user.plan]}
                  <Badge variant={STATUS_VARIANT[user.status] ?? "secondary"}>{statusLabel(user.status, t)}</Badge>
                  {user.cancelAtPeriodEnd && <Badge variant="warning">{t("billingUi.people.notRenewing")}</Badge>}
                </span>
                {user.provider && <p className="text-xs text-muted-foreground">{providerLabel(user.provider, t) ?? user.provider}</p>}
              </td>
              <td className="whitespace-nowrap text-xs">
                {user.status === "trialing" ? dateText(user.trialEndsAt, locale) : dateText(user.currentPeriodEnd, locale)}
              </td>
              <td className="tabular-nums">{user.workspacesOwned}</td>
              <td className="text-end text-xs tabular-nums">
                {user.credits ? (
                  <>
                    {t("billingUi.people.left", { count: user.credits.remainingAllowance.toLocaleString(latinDigitsLocale(numbers)) })}
                    <span className="block text-muted-foreground">
                      {t("billingUi.people.bought", { count: user.credits.balance.toLocaleString(latinDigitsLocale(numbers)) })}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td className="text-end">
                <div className="flex justify-end gap-1">
                  <Button size="xs" variant="outline" onClick={() => setPlanFor(user)}>
                    {t("billingUi.people.setPlanAction")}
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => setCreditsFor(user)}>
                    <Coins aria-hidden /> {t("billingUi.people.creditsAction")}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>
      </Section>

      <Section title={t("billingUi.people.recentPayments")} hint={t("billingUi.people.recentPaymentsHint")}>
        <AdminTable
          headers={[
            t("billingUi.view.colDate"),
            t("billingUi.people.colPerson"),
            t("billingUi.view.colItem"),
            t("billingUi.people.colProvider"),
            { label: t("billingUi.view.colAmount"), align: "right" },
            t("billingUi.view.colStatus"),
            t("billingUi.people.colReference"),
          ]}
          empty={payments.length ? undefined : <EmptyNote>{t("billingUi.people.paymentsEmpty")}</EmptyNote>}
        >
          {payments.map((payment) => (
            <tr key={payment.id}>
              <td className="whitespace-nowrap text-xs">{dateText(payment.paidAt ?? payment.createdAt, locale)}</td>
              <td className="text-xs">{payment.userEmail ?? payment.userId}</td>
              <td className="text-xs">
                {payment.purpose === "credits"
                  ? t("billingUi.people.creditsItem", { count: (payment.credits ?? 0).toLocaleString(latinDigitsLocale(numbers)) })
                  : payment.interval
                    ? t("billingUi.view.planPeriod", {
                        plan: payment.plan ? PLAN_NAMES[payment.plan] : t("billingUi.view.planFallback"),
                        period: payment.interval === "year" ? t("billingUi.period.yearly") : t("billingUi.period.monthly"),
                      })
                    : payment.plan
                      ? PLAN_NAMES[payment.plan]
                      : t("billingUi.view.planFallback")}
              </td>
              <td className="text-xs">{providerLabel(payment.provider, t) ?? payment.provider}</td>
              <td className="text-end tabular-nums">{money(payment.amount, payment.currency)}</td>
              <td>
                <Badge variant={payment.status === "paid" ? "success" : payment.status === "pending" ? "info" : "secondary"}>
                  {paymentStatusLabel(payment.status, t)}
                </Badge>
              </td>
              <td dir="ltr" className="max-w-40 truncate font-mono text-[11px] text-muted-foreground text-start rtl:text-right">
                {payment.receiptUrl ? (
                  <a href={payment.receiptUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    {payment.providerRef}
                  </a>
                ) : (
                  payment.providerRef
                )}
              </td>
            </tr>
          ))}
        </AdminTable>
      </Section>

      <PlanDialog user={planFor} onClose={(changed) => void refresh(changed)} />
      <CreditsDialog user={creditsFor} onClose={(changed) => void refresh(changed)} />
    </>
  );
}
