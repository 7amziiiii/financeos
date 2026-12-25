import type { Day, RenewalAlert } from "@financeos/core";
import { formatDay } from "@financeos/core";

/** A date as the Arabic interface shows it. */
export const dayAr = (day: Day) => formatDay(day, "medium", "ar-PS");

/** A counted number of days after a preposition: يوم، يومين، 3 أيام، 11 يومًا، 100 يوم. */
function daysAr(count: number): string {
  if (count === 1) return "يوم";
  if (count === 2) return "يومين";
  const rest = count % 100;
  return `${count} ${rest >= 3 && rest <= 10 ? "أيام" : rest >= 11 ? "يومًا" : "يوم"}`;
}

/** "today", "tomorrow", "in N days", in Modern Standard Arabic. */
export function inDaysAr(days: number): string {
  if (days === 0) return "اليوم";
  if (days === 1) return "غداً";
  return `بعد ${daysAr(days)}`;
}

export type RenewalCopyContext = {
  name: string;
  /** Formatted amount, e.g. "$12.00". */
  amountLabel: string;
  /** A commitment on the other side of the ledger (income expected) rather than a payment. */
  incoming: boolean;
  autoPay: boolean;
  autoRenew: boolean;
  /** True for a plain commitment (no subscription): the wording was rewritten for payments. */
  reworded: boolean;
};

/**
 * Arabic title and body for a renewal alert, matching the English wording that
 * `renewalAlerts` (core) and the reminder rewording produce for the same alert.
 */
export function renewalCopyAr(alert: RenewalAlert, ctx: RenewalCopyContext): { title: string; body: string } {
  const { name, amountLabel: amount } = ctx;
  const when = inDaysAr(alert.days);
  const date = dayAr(alert.date);

  if (alert.kind === "unconfirmed") {
    if (ctx.reworded && ctx.incoming) {
      return {
        title: `لم يُسجَّل استلام ${name}`,
        body: `كان متوقعاً في ${date} (${amount}) ولم يُسجَّل استلامه.`,
      };
    }
    return {
      title: `لم تُسجَّل دفعة ${name}`,
      body: `كان مستحقاً ${alert.days === -1 ? "أمس" : `قبل ${daysAr(-alert.days)}`} (${date}) ولم تُسجَّل أي دفعة.`,
    };
  }

  if (alert.kind === "renewal") {
    if (ctx.reworded) {
      if (ctx.incoming) {
        return { title: `من المتوقع ${name} ${when}`, body: `المتوقع: ${amount} في ${date}.` };
      }
      return {
        title: `${name} مستحق ${when}`,
        body: ctx.autoPay ? `دفعة تلقائية بقيمة ${amount} متوقعة في ${date}.` : `دفعة بقيمة ${amount} مستحقة في ${date}. سجّلها بعد دفعها.`,
      };
    }
    const title = alert.days === 0 ? `موعد تجديد ${name} اليوم` : alert.days === 1 ? `تجديد ${name} غداً` : `يُجدَّد ${name} ${when}`;
    const body = ctx.autoRenew ? `دفعة التجديد المتوقعة: ${amount} في ${date}.` : `التجديد يدوي قبل ${date} (${amount}).`;
    return { title, body };
  }

  if (alert.kind === "expiry") {
    return {
      title: alert.days === 0 ? `ينتهي ${name} اليوم` : alert.days === 1 ? `ينتهي ${name} غداً` : `ينتهي ${name} ${when}`,
      body: `ينتهي ${name} ${when}. سيلزمك إتمام التجديد يدوياً.`,
    };
  }

  // cancellation_deadline
  return {
    title: alert.days === 0 ? `آخر يوم لإلغاء ${name}` : `آخر موعد لإلغاء ${name} ${when}`,
    body: `ألغِ في موعد أقصاه ${date} لتجنّب خصم ${amount} عن الفترة القادمة.`,
  };
}
