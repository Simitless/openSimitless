/**
 * Auth stub. TODO: replace with Better Auth (email/password + sessions),
 * including migration of Meteor bcrypt(sha256(password)) hashes so existing
 * users keep their logins.
 *
 * Until then: a dev user is seeded at boot and every request acts as it,
 * unless an x-user-id header is provided (useful for testing multi-user
 * scenarios).
 */
import type { FastifyRequest } from "fastify";
import { controlSchema } from "@simitless/core";
import { controlDb } from "./db/control";

const DEV_EMAIL = "dev@simitless.local";

let devUserId: string | undefined;

export async function ensureDevUser(): Promise<string> {
  const [user] = await controlDb
    .insert(controlSchema.users)
    .values({ email: DEV_EMAIL, name: "Dev User" })
    .onConflictDoUpdate({
      target: controlSchema.users.email,
      set: { name: "Dev User" },
    })
    .returning({ id: controlSchema.users.id });
  if (!user) throw new Error("failed to seed dev user");
  devUserId = user.id;
  return user.id;
}

export function currentUserId(request: FastifyRequest): string {
  const header = request.headers["x-user-id"];
  if (typeof header === "string" && header.length > 0) return header;
  if (!devUserId) throw new Error("dev user not seeded — call ensureDevUser() at boot");
  return devUserId;
}
