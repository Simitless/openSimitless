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
  user: {
    deleteUser: {
      enabled: true,
      // Ownership rules (legacy deleteUser): a sole member's workspaces are
      // purged with the account; being the last owner of a shared workspace
      // blocks deletion until ownership is transferred.
      beforeDelete: async (user) => {
        const { and, eq } = await import("drizzle-orm");
        const { APIError } = await import("better-auth");
        const { controlSchema } = await import("@simitless/core");
        const { purgeWorkspace } = await import("../modules/purge");
        const { workspaceMembers } = controlSchema;

        const memberships = await controlDb
          .select({ workspaceId: workspaceMembers.workspaceId, role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(eq(workspaceMembers.userId, user.id));
        for (const membership of memberships) {
          const members = await controlDb
            .select({ userId: workspaceMembers.userId, role: workspaceMembers.role })
            .from(workspaceMembers)
            .where(eq(workspaceMembers.workspaceId, membership.workspaceId));
          if (members.length === 1) {
            await purgeWorkspace(membership.workspaceId);
            continue;
          }
          const otherOwners = members.filter(
            (member) => member.role === "owner" && member.userId !== user.id,
          );
          if (membership.role === "owner" && otherOwners.length === 0) {
            throw new APIError("BAD_REQUEST", {
              message:
                "You are the last owner of a shared workspace — transfer ownership or delete it first.",
            });
          }
          await controlDb
            .delete(workspaceMembers)
            .where(
              and(
                eq(workspaceMembers.workspaceId, membership.workspaceId),
                eq(workspaceMembers.userId, user.id),
              ),
            );
        }
        // Detach authored workspaces that survive (user left them earlier).
        await controlDb
          .update(controlSchema.workspaces)
          .set({ createdBy: null })
          .where(eq(controlSchema.workspaces.createdBy, user.id));
      },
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
