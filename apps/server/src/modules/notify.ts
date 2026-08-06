import { controlSchema } from "@simitless/core";
import { and, eq, gte, isNull } from "drizzle-orm";
import { controlDb } from "../db/control";
import { bus } from "../realtime";
import { emailProfileOf, sendTemplated } from "./emailTemplates";

/** Legacy notification statuses (critical/info/success; read = readAt). */
export type NotificationSeverity = "info" | "success" | "critical";

/** Start of the current UTC day — the legacy `tooOften` dedup window. */
export function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * B24 email policy (legacy notificationEmail): a notification only emails
 * when the user isn't looking at the app — the bell already shows it to a
 * connected user, and the email would be noise. Criticals (quota alerts,
 * security) always email: they must not depend on a socket's state.
 */
export function shouldEmail(severity: NotificationSeverity, connected: boolean): boolean {
  if (severity === "critical") return true;
  return !connected;
}

/**
 * Create an in-app notification, push a realtime nudge, and deliver it by
 * email per the policy above (unless the user opted out).
 *
 * Same-day dedup (legacy `tooOften`): an identical unread notification
 * (same user, kind and title) created today is not repeated — a hot
 * dependency chain or a chatty workflow must not fill the bell with the
 * same line, nor the inbox with the same email. Reading the first one
 * re-arms delivery.
 */
export async function notifyUser(input: {
  userId: string;
  kind: string;
  title: string;
  body?: string;
  link?: string;
  severity?: NotificationSeverity;
  /**
   * B32: the person this is from, when there is one. Its presence is what
   * makes the notification repliable — the system's own messages leave it
   * unset, and so offer nobody to write back to.
   */
  fromUserId?: string;
  /** B32: set when this notification is itself an answer to another. */
  replyToId?: string;
}): Promise<{ created: boolean; deduped: boolean }> {
  const severity = input.severity ?? "info";
  // A reply is a deliberate act by a person, so it never dedups. The same-day
  // guard below exists to stop a chatty workflow repeating itself; applied to
  // replies it would silently swallow the second "thanks, done" of the day and
  // the sender would have no idea it never arrived.
  const [duplicate] = input.replyToId
    ? [undefined]
    : await controlDb
        .select({ id: controlSchema.notifications.id })
        .from(controlSchema.notifications)
        .where(
          and(
            eq(controlSchema.notifications.userId, input.userId),
            eq(controlSchema.notifications.kind, input.kind),
            eq(controlSchema.notifications.title, input.title),
            isNull(controlSchema.notifications.readAt),
            gte(controlSchema.notifications.createdAt, utcDayStart(new Date())),
          ),
        )
        .limit(1);
  if (duplicate) return { created: false, deduped: true };

  await controlDb.insert(controlSchema.notifications).values({
    userId: input.userId,
    kind: input.kind,
    title: input.title,
    body: input.body ?? "",
    link: input.link,
    severity,
    fromUserId: input.fromUserId,
    replyToId: input.replyToId,
  });
  bus.publish({ scope: "notifications", action: "created", userId: input.userId });
  if (shouldEmail(severity, bus.isConnected(input.userId))) {
    void (async () => {
      const profile = await emailProfileOf(input.userId);
      if (profile)
        await sendTemplated("notification", profile, {
          title: input.title,
          link: input.link ?? "",
        });
    })().catch((error) => console.error("[notify] email delivery failed:", error));
  }
  return { created: true, deduped: false };
}
