import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.CORS_ORIGIN.split(","),
  emailAndPassword: {
    enabled: true,
  },
  database: drizzleAdapter(controlDb, {
    provider: "pg",
    usePlural: true,
    schema: {
      users: controlSchema.users,
      sessions: controlSchema.sessions,
      accounts: controlSchema.accounts,
      verifications: controlSchema.verifications,
    },
  }),
  advanced: {
    database: {
      // Our schema uses uuid columns; Better Auth's default ids are not UUIDs.
      generateId: () => crypto.randomUUID(),
    },
  },
});
