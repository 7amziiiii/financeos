import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { map } from "rxjs";
import { localeFromCookieHeader } from "../../i18n/locale.js";
import { aiTextArabic } from "../ai/i18n.ar.js";
import { integrationMessageArabic } from "../integrations/messages.ar.js";

const EXACT: Record<string, string> = {
  "Above your review threshold": "المبلغ أكبر من الحد الذي وضعته للمراجعة",
  "Deleted by user": "حذفها المستخدم",
  "Bulk action": "تعديل على عدة معاملات معًا",
  "Received through the API: review before posting": "وصلت من برنامج آخر: راجعها قبل تسجيلها",
  "Received through the API: choose the account": "وصلت من برنامج آخر: اختر الحساب",
};

/** Why a transaction waits for review, in Arabic. The stored text stays English; anything unknown shows as it is. */
export function reviewReasonArabic(reason: string): string {
  return reason
    .split(" · ")
    .map((sentence) => {
      if (Object.hasOwn(EXACT, sentence)) return EXACT[sentence] as string;
      const known = aiTextArabic(sentence);
      return known === sentence ? integrationMessageArabic(sentence) : known;
    })
    .join(" · ");
}

type Body = { items?: unknown; reviewReason?: unknown; possibleDuplicates?: unknown };

/** A transaction or a page of them. Only the reasons we write change: the rest is the user's data. */
export function localizeReviewReasons<T>(body: T): T {
  if (!body || typeof body !== "object" || Object.getPrototypeOf(body) !== Object.prototype) return body;
  const value = body as Body;
  const out: Body = { ...value };
  if (Array.isArray(value.items)) out.items = value.items.map(localizeReviewReasons);
  if (typeof value.reviewReason === "string") out.reviewReason = reviewReasonArabic(value.reviewReason);
  if (Array.isArray(value.possibleDuplicates))
    out.possibleDuplicates = value.possibleDuplicates.map((match: { reasons: string[] }) => ({ ...match, reasons: match.reasons.map(reviewReasonArabic) }));
  return out as T;
}

@Injectable()
export class LocalizeReviewReason implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const arabic = localeFromCookieHeader(context.switchToHttp().getRequest().headers.cookie) === "ar-PS";
    return next.handle().pipe(map((body) => (arabic ? localizeReviewReasons(body) : body)));
  }
}
