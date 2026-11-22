import { controlSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { env } from "../config";
import { controlDb } from "../db/control";
import { adminStanding, parseAdminEmails } from "./platformAdmin";

const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);

/**
 * Platform admins are configured by email (ADMIN_EMAILS), and the address has
 * to be verified — see `auth/platformAdmin.ts` for the race that listing alone
 * lost. The unverified refusal names the remedy, because the operator reading
 * it is the one person who can apply it and has no other way to learn it.
 */
export async function requirePlatformAdmin(request: FastifyRequest, reply: FastifyReply) {
  const [user] = await controlDb
    .select({
      email: controlSchema.users.email,
      emailVerified: controlSchema.users.emailVerified,
    })
    .from(controlSchema.users)
    .where(eq(controlSchema.users.id, request.userId ?? ""))
    .limit(1);
  const standing = adminStanding(user, adminEmails);
  if (standing === "unverified") {
    return reply.code(403).send({
      error:
        "platform admin only — this address is in ADMIN_EMAILS but not verified yet. Follow the " +
        "verification link in your email, or on the server run `pnpm admin:verify <address>`.",
    });
  }
  if (standing !== "admin") {
    return reply.code(403).send({ error: "platform admin only" });
  }
}
