import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { bus } from "../realtime";

/** Create an in-app notification and push a realtime nudge to that user. */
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
}
