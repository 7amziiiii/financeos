import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { map } from "rxjs";
import { localeFromCookieHeader } from "./locale.js";

// Labels the services build from @financeos/core. They are derived on every read and never stored.
const LABEL_FIELDS = new Set(["kindLabel", "statusLabel", "frequencyLabel", "billingLabel"]);
const LABELS: Record<string, string> = {
  "One-off": "لمرة واحدة",
  Weekly: "أسبوعي",
  Monthly: "شهري",
  Quarterly: "ربع سنوي",
  "Half-yearly": "نصف سنوي",
  Yearly: "سنوي",
  Custom: "مخصص",
  Subscription: "اشتراك",
  Salary: "راتب",
  Payroll: "رواتب",
  Rent: "إيجار",
  "Loan installment": "قسط قرض",
  Insurance: "تأمين",
  Tax: "ضريبة",
  "Utility bill": "فاتورة خدمات",
  "Domain renewal": "تجديد نطاق",
  Hosting: "استضافة",
  Software: "برمجيات",
  Contractor: "متعاقد",
  Education: "تعليم",
  "Expected income": "دخل متوقع",
  Other: "أخرى",
  Trial: "تجريبي",
  Active: "ساري",
  "Renewal due": "التجديد مستحق",
  Renewed: "تم التجديد",
  "Cancellation pending": "بانتظار الإلغاء",
  Cancelled: "ملغى",
  Expired: "منتهٍ",
  Paused: "موقوف مؤقتًا",
};
const UNITS: Record<string, string> = { day: "يوم", week: "أسبوع", month: "شهر", year: "سنة" };

export function arabicLabel(label: string): string {
  const every = /^Every (?:(\d+) )?(day|week|month|year)s?$/.exec(label);
  if (every) return every[1] ? `كل ${every[1]} (${UNITS[every[2] as string]})` : `كل ${UNITS[every[2] as string]}`;
  return LABELS[label] ?? label;
}

type Copy = { "ar-PS"?: { title?: string; body?: string } };

export function localizeResponse(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(localizeResponse);
  // Dates, buffers and streams serialise themselves; only plain objects are walked.
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value))
    out[key] = LABEL_FIELDS.has(key) && typeof child === "string" ? arabicLabel(child) : localizeResponse(child);
  // Inbox findings keep their English text and carry the Arabic beside it.
  const record = value as { i18n?: Copy; data?: { i18n?: Copy } };
  const copy = (record.i18n ?? record.data?.i18n)?.["ar-PS"];
  if (copy && typeof out.title === "string") {
    out.title = copy.title ?? out.title;
    out.body = copy.body ?? out.body;
  }
  return out;
}

@Injectable()
export class LocalizeResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.getType() === "http" ? context.switchToHttp().getRequest() : null;
    const arabic = localeFromCookieHeader(request?.headers?.cookie) === "ar-PS";
    return next.handle().pipe(map((body) => (arabic ? localizeResponse(body) : body)));
  }
}
