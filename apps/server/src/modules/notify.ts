import { and, eq, gte, isNull } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { emailProfileOf, sendTemplated } from "./emailTemplates";
import { bus } from "../realtime";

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
}): Promise<{ created: boolean; deduped: boolean }> {
  const severity = input.severity ?? "info";
  const [duplicate] = await controlDb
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
