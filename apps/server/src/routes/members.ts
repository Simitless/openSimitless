import { controlSchema } from "@simitless/core";
import { and, desc, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { roleAtLeast } from "../auth/roles";
import {
  currentRole,
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { logAction } from "../modules/audit";
import { sendTemplated } from "../modules/emailTemplates";
import { stillClaimable } from "../modules/invitations";
import { notifyUser } from "../modules/notify";
import { bus } from "../realtime";

const { invitations, notifications, userEmails, users, workspaceMembers, workspaces } =
  controlSchema;

const inviteSchema = z.object({
  email: z.email(),
  role: z.enum(["viewer", "member", "admin", "owner"]).default("member"),
});
const memberRoleSchema = z.object({
  role: z.enum(["viewer", "member", "admin", "owner"]),
});

const replySchema = z.object({ body: z.string().min(1).max(4000) });

const INVITATION_TTL_DAYS = 14;

export default async function memberRoutes(app: FastifyInstance) {
  // ---- workspace-scoped: members & invitations ---------------------------
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);

    /**
     * What the caller may do in this workspace.
     *
     * For the screen, not for security: every route enforces its own
     * capability, and did so long before anything asked this. But the screen
     * showed everybody everything — a member was offered "New data type",
     * Schema and Settings, and found out by a 403 that none of it was theirs
     * to use. A client cannot hide what it cannot ask about.
     *
     * `scoped` goes out raw (`{"app:<id>": […], "type:<id>": […]}`) rather
     * than resolved, because which of them applies depends on the screen the
     * reader is on, and that is the client's to know.
     */
    scoped.get(
      "/workspaces/:workspaceId/access",
      { schema: { summary: "What the caller may do in this workspace" } },
      async (request) => ({
        role: currentRole(request),
        capabilities: [...(request.capabilities ?? [])].sort(),
        scoped: request.scopedGrants ?? {},
      }),
    );

    scoped.get("/workspaces/:workspaceId/members", async (request) => {
      const { workspaceId } = request.params as { workspaceId: string };
      return controlDb
        .select({
          userId: workspaceMembers.userId,
          role: workspaceMembers.role,
          customRoleId: workspaceMembers.customRoleId,
          name: users.name,
          email: users.email,
          image: users.image,
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(eq(workspaceMembers.workspaceId, workspaceId));
    });

    scoped.get("/workspaces/:workspaceId/invitations", async (request) => {
      const { workspaceId } = request.params as { workspaceId: string };
      return (
        controlDb
          .select({
            id: invitations.id,
            email: invitations.email,
            role: invitations.role,
            createdAt: invitations.createdAt,
            expiresAt: invitations.expiresAt,
          })
          .from(invitations)
          // Declined invitations are no longer pending: they are not actionable
          // by anyone, and leaving them here would read as "still waiting".
          // Re-inviting the address revives the row (see the POST below).
          .where(
            and(
              eq(invitations.workspaceId, workspaceId),
              isNull(invitations.acceptedAt),
              isNull(invitations.declinedAt),
            ),
          )
          .orderBy(desc(invitations.createdAt))
      );
    });

    scoped.post(
      "/workspaces/:workspaceId/invitations",
      {
        preHandler: requireCapability("workspace.manageMembers"),
        schema: {
          summary: "Invite someone to the workspace",
          description: "Only an owner may invite another owner.",
          zodBody: inviteSchema,
        },
      },
      async (request, reply) => {
        const { workspaceId } = request.params as { workspaceId: string };
        const body = inviteSchema.parse(request.body);
        const inviterId = currentUserId(request);
        // Only owners may hand out the owner role.
        if (body.role === "owner" && !roleAtLeast(currentRole(request), "owner"))
          return reply.code(403).send({ error: "only an owner can invite another owner" });

        const [workspace] = await controlDb
          .select({ name: workspaces.name })
          .from(workspaces)
          .where(eq(workspaces.id, workspaceId))
          .limit(1);
        const [inviter] = await controlDb
          .select({ name: users.name, email: users.email })
          .from(users)
          .where(eq(users.id, inviterId))
          .limit(1);

        const token = crypto.randomUUID();
        const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 3600 * 1000);
        // B24 (legacy merge-on-reinvite): re-inviting a pending address updates
        // the existing invitation — new role, fresh token and expiry — instead
        // of stacking duplicates whose stale tokens all still work.
        const [pending] = await controlDb
          .select({ id: invitations.id })
          .from(invitations)
          .where(
            and(
              eq(invitations.workspaceId, workspaceId),
              eq(invitations.email, body.email.toLowerCase()),
              isNull(invitations.acceptedAt),
            ),
          )
          .limit(1);
        const [invitation] = pending
          ? await controlDb
              .update(invitations)
              // Re-inviting is how an admin asks again after a refusal, so it
              // clears the decline — otherwise the new invitation would arrive
              // already turned down and the admin would have no way to reopen it.
              .set({
                role: body.role,
                token,
                invitedBy: inviterId,
                expiresAt,
                declinedAt: null,
                declinedBy: null,
              })
              .where(eq(invitations.id, pending.id))
              .returning()
          : await controlDb
              .insert(invitations)
              .values({
                workspaceId,
                email: body.email.toLowerCase(),
                role: body.role,
                token,
                invitedBy: inviterId,
                expiresAt,
              })
              .returning();

        const acceptUrl = `${env.WEB_URL}/invite/${token}`;
        // Localized template; invitees with an account get their own language.
        const [invitee] = await controlDb
          .select({ id: users.id, locale: users.locale, emailVerified: users.emailVerified })
          .from(users)
          .where(eq(users.email, body.email.toLowerCase()))
          .limit(1);
        await sendTemplated(
          "invitation",
          { id: invitee?.id, email: body.email, locale: invitee?.locale ?? "en" },
          {
            workspaceName: workspace?.name ?? "a workspace",
            inviterName: inviter?.name || inviter?.email || "Someone",
            acceptUrl,
          },
        );
        // The in-app notice carries the accept link, so it goes only to an
        // account that has proved it owns the address. An unproven one may be
        // somebody who registered the invitee's address first; the invitee
        // still gets the email, which is addressed to the address itself.
        if (invitee?.emailVerified) {
          await notifyUser({
            userId: invitee.id,
            kind: "invitation",
            title: `You were invited to "${workspace?.name ?? "a workspace"}"`,
            link: `/invite/${token}`,
            // A person invited them, so a person can be replied to — asking
            // "what is this workspace?" should not require finding an address.
            fromUserId: inviterId,
          });
        }

        return reply.code(201).send({ id: invitation?.id, email: body.email, role: body.role });
      },
    );

    scoped.delete(
      "/workspaces/:workspaceId/invitations/:invitationId",
      { preHandler: requireCapability("workspace.manageMembers") },
      async (request, reply) => {
        const { workspaceId, invitationId } = request.params as {
          workspaceId: string;
          invitationId: string;
        };
        const deleted = await controlDb
          .delete(invitations)
          .where(and(eq(invitations.workspaceId, workspaceId), eq(invitations.id, invitationId)))
          .returning({ id: invitations.id });
        if (deleted.length === 0) return reply.code(404).send({ error: "invitation not found" });
        return reply.code(204).send();
      },
    );

    /** Change a member's role. Owner grants/demotions require the owner role. */
    scoped.patch(
      "/workspaces/:workspaceId/members/:userId",
      {
        preHandler: requireCapability("workspace.manageMembers"),
        schema: {
          summary: "Change a member's role",
          zodBody: memberRoleSchema,
        },
      },
      async (request, reply) => {
        const { workspaceId, userId } = request.params as {
          workspaceId: string;
          userId: string;
        };
        const { role } = memberRoleSchema.parse(request.body);
        const [target] = await controlDb
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(
            and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
          )
          .limit(1);
        if (!target) return reply.code(404).send({ error: "member not found" });

        const actorIsOwner = roleAtLeast(currentRole(request), "owner");
        if ((role === "owner" || target.role === "owner") && !actorIsOwner)
          return reply.code(403).send({ error: "only an owner can change owner roles" });
        if (target.role === "owner" && role !== "owner") {
          const owners = await controlDb
            .select({ userId: workspaceMembers.userId })
            .from(workspaceMembers)
            .where(
              and(
                eq(workspaceMembers.workspaceId, workspaceId),
                eq(workspaceMembers.role, "owner"),
              ),
            );
          if (owners.length <= 1)
            return reply.code(400).send({ error: "a workspace needs at least one owner" });
        }

        await controlDb
          .update(workspaceMembers)
          .set({ role })
          .where(
            and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
          );
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "member.role-changed",
          detail: { memberId: userId, from: target.role, to: role },
        });
        bus.publish({ scope: "workspaces", action: "updated", workspaceId });
        return { userId, role };
      },
    );

    /** Remove a member. Admins remove others; anyone may remove themselves (leave). */
    scoped.delete("/workspaces/:workspaceId/members/:userId", async (request, reply) => {
      const { workspaceId, userId } = request.params as {
        workspaceId: string;
        userId: string;
      };
      const self = userId === currentUserId(request);
      if (!self && !roleAtLeast(currentRole(request), "admin"))
        return reply.code(403).send({ error: "requires the admin role" });

      const [target] = await controlDb
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
        )
        .limit(1);
      if (!target) return reply.code(404).send({ error: "member not found" });
      if (!self && target.role === "owner" && !roleAtLeast(currentRole(request), "owner"))
        return reply.code(403).send({ error: "only an owner can remove an owner" });
      if (target.role === "owner") {
        const owners = await controlDb
          .select({ userId: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(
            and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.role, "owner")),
          );
        if (owners.length <= 1)
          return reply.code(400).send({ error: "a workspace needs at least one owner" });
      }

      await controlDb
        .delete(workspaceMembers)
        .where(
          and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
        );
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: self ? "member.left" : "member.removed",
        detail: { memberId: userId },
      });
      bus.publish({ scope: "workspaces", action: "updated", workspaceId });
      return reply.code(204).send();
    });
  });

  // ---- user-scoped: accept invitations, notifications --------------------
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);

    /**
     * B32 — every invitation waiting on me, wherever it came from.
     *
     * Until now an invitation could only be reached through the token link in
     * the notification that announced it. Lose the notification and the
     * invitation is effectively gone, even though it is still valid.
     *
     * "Mine" means addressed to an email this account has **proved** it owns:
     * the sign-in address, plus B22 secondary addresses that are verified.
     * Unverified ones are deliberately excluded — otherwise adding someone
     * else's address to my account would list, and let me accept, invitations
     * meant for them.
     */
    scoped.get("/invitations", async (request) => {
      const userId = currentUserId(request);
      const [user] = await controlDb
        .select({ email: users.email, emailVerified: users.emailVerified })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      const verified = await controlDb
        .select({ email: userEmails.email })
        .from(userEmails)
        .where(and(eq(userEmails.userId, userId), isNotNull(userEmails.verifiedAt)));

      // The sign-in address counts only once it is verified too. It used to
      // count unconditionally, which is the same hole the secondary-address
      // rule above closes, one door over: sign-up never proves the address,
      // so registering `bob@acme.com` listed — and let you accept — every
      // invitation Acme had sent Bob.
      const mine = [
        user?.emailVerified ? user.email : undefined,
        ...verified.map((row) => row.email),
      ]
        .filter((email): email is string => typeof email === "string" && email !== "")
        .map((email) => email.toLowerCase());
      if (mine.length === 0) return [];

      return (
        controlDb
          .select({
            token: invitations.token,
            role: invitations.role,
            email: invitations.email,
            createdAt: invitations.createdAt,
            expiresAt: invitations.expiresAt,
            workspaceId: invitations.workspaceId,
            workspaceName: workspaces.name,
            invitedByName: users.name,
            invitedByEmail: users.email,
          })
          .from(invitations)
          .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
          // The inviter may have been deleted since; a left join keeps the
          // invitation listed rather than dropping it with its author.
          .leftJoin(users, eq(users.id, invitations.invitedBy))
          .where(
            and(
              inArray(invitations.email, mine),
              isNull(invitations.acceptedAt),
              isNull(invitations.declinedAt),
              gt(invitations.expiresAt, new Date()),
            ),
          )
          .orderBy(desc(invitations.createdAt))
      );
    });

    /** B32 — turn one down. Idempotent-ish: a second decline is a 410, as accept is. */
    scoped.post("/invitations/:token/decline", async (request, reply) => {
      const { token } = request.params as { token: string };
      const userId = currentUserId(request);
      const [invitation] = await controlDb
        .select()
        .from(invitations)
        .where(eq(invitations.token, token))
        .limit(1);
      if (!invitation) return reply.code(404).send({ error: "invitation not found" });
      if (invitation.acceptedAt) return reply.code(410).send({ error: "already accepted" });
      if (invitation.declinedAt) return reply.code(410).send({ error: "already declined" });

      await controlDb
        .update(invitations)
        .set({ declinedAt: new Date(), declinedBy: userId })
        .where(eq(invitations.id, invitation.id));
      return reply.code(204).send();
    });

    scoped.get("/invitations/:token", async (request, reply) => {
      const { token } = request.params as { token: string };
      const [invitation] = await controlDb
        .select({
          workspaceId: invitations.workspaceId,
          role: invitations.role,
          acceptedAt: invitations.acceptedAt,
          declinedAt: invitations.declinedAt,
          expiresAt: invitations.expiresAt,
          workspaceName: workspaces.name,
        })
        .from(invitations)
        .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
        .where(eq(invitations.token, token))
        .limit(1);
      if (!invitation) return reply.code(404).send({ error: "invitation not found" });
      if (invitation.acceptedAt) return reply.code(410).send({ error: "already accepted" });
      if (invitation.declinedAt) return reply.code(410).send({ error: "declined" });
      if (invitation.expiresAt < new Date()) return reply.code(410).send({ error: "expired" });
      return { workspaceName: invitation.workspaceName, role: invitation.role };
    });

    scoped.post("/invitations/:token/accept", async (request, reply) => {
      const { token } = request.params as { token: string };
      const userId = currentUserId(request);
      const [invitation] = await controlDb
        .select()
        .from(invitations)
        .where(eq(invitations.token, token))
        .limit(1);
      if (!invitation) return reply.code(404).send({ error: "invitation not found" });
      if (invitation.acceptedAt) return reply.code(410).send({ error: "already accepted" });
      if (invitation.declinedAt) return reply.code(410).send({ error: "declined" });
      if (invitation.expiresAt < new Date()) return reply.code(410).send({ error: "expired" });

      // L5 — claim, then join, in one transaction. The checks above were a
      // read followed by an unconditional write, so two accounts holding the
      // same token (a forwarded mail) could both pass them and both join —
      // one invitation, two members. The claim is now the UPDATE itself,
      // conditional on the invitation still being open, and whoever loses the
      // race gets the same 410 a late arrival would.
      const claimed = await controlDb.transaction(async (tx) => {
        const [won] = await tx
          .update(invitations)
          .set({ acceptedAt: new Date(), acceptedBy: userId })
          .where(stillClaimable(invitation.id, new Date()))
          .returning({ id: invitations.id });
        if (!won) return false;
        await tx
          .insert(workspaceMembers)
          .values({ workspaceId: invitation.workspaceId, userId, role: invitation.role })
          .onConflictDoNothing();
        return true;
      });
      if (!claimed) return reply.code(410).send({ error: "already accepted" });

      bus.publish({
        scope: "workspaces",
        action: "updated",
        workspaceId: invitation.workspaceId,
      });
      if (invitation.invitedBy) {
        const [accepter] = await controlDb
          .select({ name: users.name, email: users.email })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        await notifyUser({
          userId: invitation.invitedBy,
          kind: "invitation-accepted",
          title: `${accepter?.name || accepter?.email || "Someone"} joined your workspace`,
          severity: "success",
          fromUserId: userId,
        });
      }
      return { workspaceId: invitation.workspaceId };
    });

    /**
     * B32 — the bell reads the first page of this; `/notifications` reads the
     * rest. `unread=1` narrows to what still wants attention, and `limit` lets
     * the page ask for more than the bell's handful.
     *
     * The sender is joined in because a notification from a person reads
     * completely differently from one from the system, and because it is what
     * the reply box needs to exist at all.
     */
    scoped.get("/notifications", async (request) => {
      const userId = currentUserId(request);
      const query = request.query as { unread?: string; limit?: string };
      const unreadOnly = query.unread === "1" || query.unread === "true";
      const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
      const sender = alias(users, "sender");
      return controlDb
        .select({
          id: notifications.id,
          kind: notifications.kind,
          title: notifications.title,
          body: notifications.body,
          link: notifications.link,
          severity: notifications.severity,
          readAt: notifications.readAt,
          createdAt: notifications.createdAt,
          replyToId: notifications.replyToId,
          fromUserId: notifications.fromUserId,
          fromName: sender.name,
          fromEmail: sender.email,
        })
        .from(notifications)
        .leftJoin(sender, eq(sender.id, notifications.fromUserId))
        .where(
          unreadOnly
            ? and(eq(notifications.userId, userId), isNull(notifications.readAt))
            : eq(notifications.userId, userId),
        )
        .orderBy(desc(notifications.createdAt))
        .limit(limit);
    });

    /**
     * B32 — answer a notification that came from a person.
     *
     * Replying is only offered where there is somebody to reply to: a quota
     * alert or a failed workflow has no author, and `from_user_id` being null
     * is what says so. Reading the original as part of this is not a formality
     * — it is the authorisation check, because the reply target is taken from
     * the stored row rather than from anything the caller sends.
     */
    scoped.post("/notifications/:notificationId/reply", async (request, reply) => {
      const { notificationId } = request.params as { notificationId: string };
      const body = replySchema.parse(request.body);
      const userId = currentUserId(request);

      const [original] = await controlDb
        .select({
          id: notifications.id,
          title: notifications.title,
          link: notifications.link,
          fromUserId: notifications.fromUserId,
        })
        .from(notifications)
        // Scoped to me: replying to somebody else's notification is not mine
        // to do, and the id alone must not be enough to reach them.
        .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
        .limit(1);
      if (!original) return reply.code(404).send({ error: "notification not found" });
      if (!original.fromUserId)
        return reply.code(400).send({ error: "this notification has nobody to reply to" });
      if (original.fromUserId === userId)
        return reply.code(400).send({ error: "that is your own message" });

      const [me] = await controlDb
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      await notifyUser({
        userId: original.fromUserId,
        kind: "reply",
        title: `${me?.name || me?.email || "Someone"} replied`,
        body: body.body,
        // Back to the thread, not to whatever the original pointed at: the
        // reply is about the conversation, and the original link may lead
        // somewhere the recipient cannot follow.
        link: "/notifications",
        fromUserId: userId,
        replyToId: original.id,
      });
      return reply.code(201).send({ ok: true });
    });

    scoped.post("/notifications/:notificationId/read", async (request, reply) => {
      const { notificationId } = request.params as { notificationId: string };
      const userId = currentUserId(request);
      const updated = await controlDb
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
        .returning({ id: notifications.id });
      if (updated.length === 0) return reply.code(404).send({ error: "notification not found" });
      return { ok: true };
    });

    scoped.post("/notifications/read-all", async (request) => {
      const userId = currentUserId(request);
      await controlDb
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
      return { ok: true };
    });
  });
}
