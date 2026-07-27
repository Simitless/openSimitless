import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { anonymous, magicLink } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { controlSchema, newId } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";

export const auth = betterAuth({
  plugins: [
    // Legacy auto-created guest accounts: visitors can start working
    // immediately and claim the account later by signing up — their
    // workspaces move with them.
    anonymous({
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        const { workspaceMembers, workspaces } = controlSchema;
        const memberships = await controlDb
          .select()
          .from(workspaceMembers)
          .where(eq(workspaceMembers.userId, anonymousUser.user.id));
        for (const membership of memberships) {
          await controlDb
            .insert(workspaceMembers)
            .values({ ...membership, userId: newUser.user.id })
            .onConflictDoNothing();
        }
        await controlDb
          .update(workspaces)
          .set({ createdBy: newUser.user.id })
          .where(eq(workspaces.createdBy, anonymousUser.user.id));
      },
    }),
    // M48 P2 passwordless sign-in: requested via the portal routes (which add
    // their own rate limit and a neutral response); verifying a link marks the
    // email verified, which is exactly the portal's data-access gate.
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        const { sendMail } = await import("../modules/email");
        await sendMail({
          to: email,
          subject: "Your sign-in link",
          text:
            `Follow this link to sign in:\n\n${url}\n\n` +
            `The link expires in a few minutes and can be used once. ` +
            `If you didn't request it, you can ignore this email.`,
        });
      },
    }),
  ],
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  // Resolved per request rather than fixed at boot: a portal on a customer's
  // own hostname (M49) is an origin nobody could have listed in the
  // environment, and an expired or deleted domain has to lose that trust
  // without a restart. Cookies stay host-only regardless — see
  // modules/domainOrigins.ts for why that matters.
  trustedOrigins: async () => {
    const { allowedOrigins } = await import("../modules/domainOrigins");
    return allowedOrigins();
  },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      const { emailProfileOf, sendTemplated } = await import("../modules/emailTemplates");
      const profile = (await emailProfileOf(user.id)) ?? { email: user.email, name: user.name };
      await sendTemplated("passwordReset", profile, { name: user.name || "", url });
    },
  },
  user: {
    deleteUser: {
      enabled: true,
      // Ownership rules (legacy deleteUser): a sole member's workspaces are
      // purged with the account; being the last owner of a shared workspace
      // blocks deletion until ownership is transferred.
      beforeDelete: async (user) => {
        const { APIError } = await import("better-auth");
        const { releaseUserOwnerships } = await import("../modules/accounts");
        try {
          await releaseUserOwnerships(user.id);
        } catch (error) {
          throw new APIError("BAD_REQUEST", {
            message: error instanceof Error ? error.message : String(error),
          });
        }
      },
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }) => {
      const { emailProfileOf, sendTemplated } = await import("../modules/emailTemplates");
      const profile = (await emailProfileOf(user.id)) ?? { email: user.email, name: user.name };
      await sendTemplated("emailVerification", profile, { name: user.name || "", url });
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
      // Typed ids per model (TypeID); unknown models get the opaque prefix.
      generateId: ({ model }) => {
        const entity =
          model === "user"
            ? "user"
            : model === "session"
              ? "session"
              : model === "account"
                ? "account"
                : model === "verification"
                  ? "verification"
                  : "opaque";
        return newId(entity);
      },
    },
  },
});
