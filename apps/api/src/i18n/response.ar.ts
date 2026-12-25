import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { map } from "rxjs";
import { localeFromCookieHeader } from "./locale.js";

// Labels the services build from @financeos/core. They are derived on every read and never stored.
const LABEL_FIELDS = new Set(["kindLabel", "statusLabel", "frequencyLabel", "billingLabel"]);
const LABELS: Record<string, string> = {
  "One-off": "لمرة واحدة",
  Weekly: "أسبوعي",
  Monthly: "شهري",
  Quarterly: "كل 3 أشهر",
  "Half-yearly": "كل 6 أشهر",
  Yearly: "سنوي",
  Custom: "مدة أخرى",
  Subscription: "اشتراك",
  Salary: "راتب",
  Payroll: "رواتب الموظفين",
  Rent: "إيجار",
  "Loan installment": "قسط قرض",
  Insurance: "تأمين",
  Tax: "ضريبة",
  "Utility bill": "كهرباء أو ماء أو إنترنت",
  "Domain renewal": "تجديد عنوان موقع",
  Hosting: "استضافة موقع",
  Software: "برنامج",
  Contractor: "عامل بالاتفاق",
  Education: "تعليم",
  "Expected income": "مال ستستلمه",
  Other: "أخرى",
  Trial: "فترة تجربة",
  Active: "يعمل",
  "Renewal due": "حان وقت التجديد",
  Renewed: "تم التجديد",
  "Cancellation pending": "سيُلغى قريباً",
  Cancelled: "ملغى",
  Expired: "انتهى",
  Paused: "متوقف مؤقتًا",
};
// [one, two, three to ten, eleven and more]
const UNITS: Record<string, [string, string, string, string]> = {
  day: ["يوم", "يومين", "أيام", "يومًا"],
  week: ["أسبوع", "أسبوعين", "أسابيع", "أسبوعًا"],
  month: ["شهر", "شهرين", "أشهر", "شهرًا"],
  year: ["سنة", "سنتين", "سنوات", "سنة"],
};

function every(count: number, unit: string): string {
  const [one, two, few, many] = UNITS[unit] as [string, string, string, string];
  if (count === 1) return `كل ${one}`;
  if (count === 2) return `كل ${two}`;
  return `كل ${count} ${count % 100 >= 3 && count % 100 <= 10 ? few : many}`;
}

export function arabicLabel(label: string): string {
  const custom = /^Every (?:(\d+) )?(day|week|month|year)s?$/.exec(label);
  if (custom) return every(Number(custom[1] ?? 1), custom[2] as string);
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
