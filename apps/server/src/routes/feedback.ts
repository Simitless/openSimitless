import { controlSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { currentUserId, requireUser } from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { sendMail } from "../modules/email";
import { HOUR_MS, rateLimit } from "../modules/rateLimit";

const { users } = controlSchema;

/**
 * B32 — say something to the people who run this.
 *
 * Two doors, one route. `general` is the in-app widget: a person is looking at
 * something and wants to tell somebody about it. `exit` is the prompt on
 * account deletion (legacy `sendFeedbackEmail`) — the one moment a departing
 * user will ever explain why, and the last moment they are still around to ask.
 */
const feedbackSchema = z.object({
  message: z.string().min(1).max(5000),
  kind: z.enum(["general", "exit"]).default("general"),
  /** Where they were when they said it — the page path, nothing more. */
  context: z.string().max(500).optional(),
});

/** Who hears it: a dedicated address if set, otherwise the platform admins. */
export function feedbackRecipients(): string[] {
  const configured = env.FEEDBACK_EMAIL.trim() || env.ADMIN_EMAILS;
  return configured
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);
}

export default async function feedbackRoutes(app: FastifyInstance) {
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);

    scoped.post(
      "/feedback",
      {
        schema: {
          summary: "Send feedback to the operators",
          description:
            "Free text from a signed-in user. `exit` is the optional note given " +
            "when deleting an account; `general` is the in-app widget.",
          zodBody: feedbackSchema,
        },
      },
      async (request, reply) => {
        const body = feedbackSchema.parse(request.body);
        const userId = currentUserId(request);

        // A signed-in user is not a reason to trust a mail-sending endpoint
        // without a ceiling: one account should not be able to bury the
        // operators' inbox. Generous enough that nobody with something to say
        // ever meets it.
        const { limited } = await rateLimit(`feedback:${userId}`, HOUR_MS, 10);
        if (limited) return reply.code(429).send({ error: "too many messages, try again later" });

        const recipients = feedbackRecipients();
        // Say so rather than accept it and drop it. Silently swallowing
        // somebody's feedback is worse than admitting there is nowhere to put
        // it — the caller can then decide what to tell them.
        if (recipients.length === 0)
          return reply.code(503).send({ error: "feedback is not configured on this server" });

        const [user] = await controlDb
          .select({ email: users.email, name: users.name })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);

        const who = `${user?.name || "(no name)"} <${user?.email ?? "unknown"}> [${userId}]`;
        const subject =
          body.kind === "exit"
            ? `Account deleted — exit feedback from ${user?.email ?? userId}`
            : `Feedback from ${user?.email ?? userId}`;
        const text = [
          body.message,
          "",
          "—",
          `From: ${who}`,
          body.context ? `Page: ${body.context}` : null,
          `Kind: ${body.kind}`,
        ]
          .filter((line) => line !== null)
          .join("\n");

        // The sender's address rides in the body rather than as a Reply-To:
        // `Mail` has no such field, and adding one means changing the transport
        // plugin contract for a convenience.
        await sendMail({ to: recipients.join(","), subject, text });
        return reply.code(202).send({ ok: true });
      },
    );
  });
}
