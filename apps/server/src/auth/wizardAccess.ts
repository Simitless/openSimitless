import { dataSchema } from "@simitless/core";
import { and, eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { dataDbForWorkspace } from "../db/routing";
import { roleAtLeast } from "./roles";

/**
 * Per-wizard start/cancel restriction (M57 P2), the same allow-list shape as
 * `requireAppAccess`'s `restricted_to`: NULL = every member holding the
 * workspace-wide `wizard.start`/`wizard.cancel` capability may act on this
 * wizard's runs; an array of user ids narrows that to just them (+ admins+).
 * Runs after `requireCapability`, which is the floor this further narrows.
 */
export function requireWizardAccess() {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const { workspaceId, appId, wizardId } = (request.params ?? {}) as {
      workspaceId?: string;
      appId?: string;
      wizardId?: string;
    };
    if (!workspaceId || !appId || !wizardId || !request.userId) return;

    // Looked up within the app in the path, and before the admin shortcut:
    // `requireAppAccess` vouched for that app only, so a wizard from another
    // one is not this route's to run or cancel, for anybody.
    const { db } = await dataDbForWorkspace(workspaceId);
    const [wizard] = await db
      .select({ restrictedTo: dataSchema.wizards.restrictedTo })
      .from(dataSchema.wizards)
      .where(
        and(
          eq(dataSchema.wizards.workspaceId, workspaceId),
          eq(dataSchema.wizards.appId, appId),
          eq(dataSchema.wizards.id, wizardId),
        ),
      )
      .limit(1);
    if (!wizard) return reply.code(404).send({ error: "wizard not found" });
    if (roleAtLeast(request.memberRole, "admin")) return;
    const allowList = wizard.restrictedTo;
    if (Array.isArray(allowList) && !allowList.includes(request.userId)) {
      return reply.code(403).send({ error: "this wizard is restricted to specific members" });
    }
  };
}
