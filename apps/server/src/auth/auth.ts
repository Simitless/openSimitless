import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { anonymous, magicLink } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { controlSchema, newId } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { configuredSocialProviders, type OAuthCredentials } from "./socialProviders";

/**
 * The providers to hand Better Auth, and the list the portal draws buttons
 * from. Both come from one place — see `socialProviders.ts` for what "offered"
 * means and why the credentials are deployment-wide.
 */
function socialProviders(): Record<string, OAuthCredentials> {
  return configuredSocialProviders(env as unknown as Record<string, string | undefined>);
}

/** Which providers are on offer — read by the portal to draw its buttons. */
export function portalSocialProviders(): string[] {
  return Object.keys(socialProviders());
}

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
  /**
   * B28 (M48 P3) — OAuth sign-in, offered to **portal end-users**.
   *
   * Built from whichever providers the deployment configured; an unconfigured
   * one is not listed, so Better Auth never mounts a route that could only
   * fail. See `config.ts` for why the credentials are deployment-wide rather
   * than per app, and `portalSocialProviders()` for what the portal shows.
   *
   * A social sign-in produces a session and nothing else — no workspace
   * membership, and no portal grant. The grant is claimed afterwards by the
   * portal page through the `/claim` route the magic link already uses, which
   * is what keeps "who is this person" and "what may they reach" separate.
   */
  socialProviders: socialProviders(),
  /**
   * An OAuth provider has already proved the address it hands over, and
   * Better Auth records that on the account. Trusting it is what makes social
   * sign-in useful for a portal at all: the portal's data routes gate on a
   * verified email, and a user who has just proved their identity to Google
   * should not then be asked to find a confirmation mail.
   */
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: [...portalSocialProviders(), "email-password"],
    },
  },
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
