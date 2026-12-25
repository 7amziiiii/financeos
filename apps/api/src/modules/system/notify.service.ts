import { Injectable, Logger } from "@nestjs/common";
import { and, count, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db, type Executor } from "../../db/index.js";
import { inboxItems, notifications, userSettings, users, workspaceMembers } from "../../db/schema/index.js";
import type { InboxData } from "../../db/schema/types.js";
import { env } from "../../env.js";
import { type Locale, localesForUsers, pick } from "../../i18n/locale.js";
import { appLink, sendEmail } from "./email.service.js";

/** Text in the recipient's language: a plain string, or a function of the locale that renders it. */
export type Localized = string | ((locale: Locale) => string);

export const renderText = (text: Localized | undefined, locale: Locale): string | null => {
  if (text === undefined) return null;
  return typeof text === "function" ? text(locale) : text;
};

export type Notice = {
  workspaceId: string;
  /** Recipients; defaults to every member who can act (not viewers). */
  userIds?: string[];
  kind: string;
  severity?: "info" | "success" | "warning" | "critical";
  /** Rendered per recipient at insert and email time, in each recipient's locale. */
  title: Localized;
  body?: Localized;
  link?: string;
  entityType?: string;
  entityId?: string;
  /** Same key, same user: never notified twice. */
  dedupeKey: string;
  email?: boolean;
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger("Notifications");

  async notify(notice: Notice, exec: Executor = db): Promise<number> {
    const recipients =
      notice.userIds ??
      (
        await exec
          .select({ userId: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(and(eq(workspaceMembers.workspaceId, notice.workspaceId), ne(workspaceMembers.role, "viewer")))
      ).map((row) => row.userId);
    if (!recipients.length) return 0;

    const locales = await localesForUsers(recipients, exec);
    const inserted = await exec
      .insert(notifications)
      .values(
        recipients.map((userId) => {
          const locale = locales.get(userId) ?? "en";
          return {
            workspaceId: notice.workspaceId,
            userId,
            kind: notice.kind,
            severity: notice.severity ?? "info",
            title: renderText(notice.title, locale) ?? "",
            body: renderText(notice.body, locale),
            link: notice.link ?? null,
            entityType: notice.entityType ?? null,
            entityId: notice.entityId ?? null,
            dedupeKey: notice.dedupeKey,
          };
        }),
      )
      .onConflictDoNothing()
      .returning({ id: notifications.id, userId: notifications.userId });

    if (notice.email !== false && inserted.length && env.RESEND_API_KEY) {
      void this.email(
        inserted.map((row) => row.userId),
        notice,
        locales,
      ).catch((error) => this.logger.warn(`Email for ${notice.dedupeKey} failed: ${error instanceof Error ? error.message : error}`));
    }
    return inserted.length;
  }

  /** Optional email channel, honouring each user's preference. */
  private async email(userIds: string[], notice: Notice, locales: Map<string, Locale>) {
    const rows = await db
      .select({ id: users.id, email: users.email, preferences: userSettings.preferences })
      .from(users)
      .leftJoin(userSettings, eq(userSettings.userId, users.id))
      .where(inArray(users.id, userIds));
    for (const row of rows) {
      if (row.preferences?.notifications?.email === false) continue;
      const locale = locales.get(row.id) ?? "en";
      const title = renderText(notice.title, locale) ?? "";
      const body = renderText(notice.body, locale);
      const result = await sendEmail({
        to: row.email,
        locale,
        subject: title,
        preview: body ?? undefined,
        heading: title,
        paragraphs: body ? [body] : [],
        action: {
          label: pick(locale, { en: "Open in FinanceOS", ar: "افتح في FinanceOS" }),
          url: appLink(notice.link ?? "/"),
        },
        footnote: pick(locale, {
          en: "You get these because email alerts are on. Turn them off in Settings → Notifications.",
          ar: "تصلك هذه الرسائل لأنك فعّلت التنبيهات بالبريد. لإيقافها: الإعدادات ← الإشعارات.",
        }),
      });
      if (result.delivered) {
        await db
          .update(notifications)
          .set({ emailedAt: new Date() })
          .where(and(eq(notifications.userId, row.id), eq(notifications.dedupeKey, notice.dedupeKey)));
      }
    }
  }

  list(userId: string, workspaceId: string, options: { unreadOnly?: boolean; limit?: number }) {
    return db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.workspaceId, workspaceId), options.unreadOnly ? isNull(notifications.readAt) : undefined))
      .orderBy(desc(notifications.createdAt))
      .limit(options.limit ?? 50);
  }

  async unreadCount(userId: string, workspaceId: string) {
    const [row] = await db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.workspaceId, workspaceId), isNull(notifications.readAt)));
    return row?.value ?? 0;
  }

  async markRead(userId: string, ids: string[] | "all", workspaceId: string) {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.workspaceId, workspaceId),
          isNull(notifications.readAt),
          ids === "all" ? undefined : inArray(notifications.id, ids),
        ),
      );
  }
}

export type InboxUpsert = {
  workspaceId: string;
  kind:
    | "duplicate"
    | "recurring_candidate"
    | "subscription_candidate"
    | "anomaly"
    | "integration_error"
    | "budget_warning"
    | "price_change"
    | "renewal"
    | "large_transaction"
    | "forecast_warning"
    | "receivable_overdue"
    | "observation";
  severity?: "info" | "success" | "warning" | "critical";
  /** English title and body, stored as is. */
  title: string;
  body?: string;
  /** Arabic (ar-PS) title and body, stored in `data.i18n`; the inbox shows them to Arabic users. */
  i18n?: InboxData["i18n"];
  data?: InboxData;
  entityType?: string;
  entityId?: string;
  dedupeKey: string;
};

/** The item's stored data, with its translations merged in. */
const dataWithI18n = (item: InboxUpsert): InboxData => {
  const data: InboxData = { ...(item.data ?? {}) };
  if (item.i18n) data.i18n = item.i18n;
  return data;
};

@Injectable()
export class InboxService {
  /**
   * Creates the item, or refreshes it while it is still open. A dismissed or
   * resolved item stays that way: the same finding does not come back.
   */
  async upsert(item: InboxUpsert, exec: Executor = db) {
    const [row] = await exec
      .insert(inboxItems)
      .values({
        workspaceId: item.workspaceId,
        kind: item.kind,
        severity: item.severity ?? "info",
        title: item.title,
        body: item.body ?? null,
        data: dataWithI18n(item),
        entityType: item.entityType ?? null,
        entityId: item.entityId ?? null,
        dedupeKey: item.dedupeKey,
      })
      .onConflictDoUpdate({
        target: [inboxItems.workspaceId, inboxItems.dedupeKey],
        set: { title: item.title, body: item.body ?? null, data: dataWithI18n(item), severity: item.severity ?? "info", updatedAt: new Date() },
        setWhere: sql`${inboxItems.status} = 'open'`,
      })
      .returning({ id: inboxItems.id });
    return row?.id ?? null;
  }

  async resolveByKey(workspaceId: string, dedupeKey: string, userId: string | null, exec: Executor = db) {
    await exec
      .update(inboxItems)
      .set({ status: "resolved", resolvedAt: new Date(), resolvedBy: userId })
      .where(and(eq(inboxItems.workspaceId, workspaceId), eq(inboxItems.dedupeKey, dedupeKey), eq(inboxItems.status, "open")));
  }

  async resolveForEntity(workspaceId: string, entityId: string, kinds: InboxUpsert["kind"][], userId: string | null, exec: Executor = db) {
    await exec
      .update(inboxItems)
      .set({ status: "resolved", resolvedAt: new Date(), resolvedBy: userId })
      .where(and(eq(inboxItems.workspaceId, workspaceId), eq(inboxItems.entityId, entityId), inArray(inboxItems.kind, kinds), eq(inboxItems.status, "open")));
  }
}
