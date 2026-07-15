import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { emailProfileOf, sendTemplated } from "./emailTemplates";
import { bus } from "../realtime";

/**
 * Create an in-app notification, push a realtime nudge, and deliver it by
 * email too (legacy notificationEmail) unless the user opted out.
 */
export async function notifyUser(input: {
  userId: string;
  kind: string;
  title: string;
  body?: string;
  link?: string;
}): Promise<void> {
  await controlDb.insert(controlSchema.notifications).values({
    userId: input.userId,
    kind: input.kind,
    title: input.title,
    body: input.body ?? "",
    link: input.link,
  });
  bus.publish({ scope: "notifications", action: "created", userId: input.userId });
  void (async () => {
    const profile = await emailProfileOf(input.userId);
    if (profile)
      await sendTemplated("notification", profile, {
        title: input.title,
        link: input.link ?? "",
      });
  })().catch((error) => console.error("[notify] email delivery failed:", error));
}
