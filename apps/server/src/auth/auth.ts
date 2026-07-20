import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { sendMail } from "../modules/email";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.CORS_ORIGIN.split(","),
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      await sendMail({
        to: user.email,
        subject: "Reset your Simitless password",
        text: `Hello ${user.name || ""},\n\nSomeone requested a password reset for this account. Open the link below to choose a new password (it expires in one hour):\n\n${url}\n\nIf this wasn't you, you can safely ignore this email.`,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendMail({
        to: user.email,
        subject: "Verify your Simitless email address",
        text: `Hello ${user.name || ""},\n\nPlease confirm this email address by opening the link below:\n\n${url}\n\nIf you didn't create a Simitless account, you can ignore this email.`,
      });
    },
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
