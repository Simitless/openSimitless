import { and, eq } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import { purgeWorkspace } from "./purge";

const { users, workspaceMembers, workspaces } = controlSchema;

/**
 * Ownership rules shared by self-service account deletion (Better Auth
 * beforeDelete) and the admin force-delete: workspaces where the user is
 * the sole member are purged with the account; being the last owner of a
 * shared workspace blocks deletion until ownership is transferred.
 * Throws with a human message when blocked.
 */
export async function releaseUserOwnerships(userId: string): Promise<void> {
  const memberships = await controlDb
    .select({ workspaceId: workspaceMembers.workspaceId, role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, userId));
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
      (member) => member.role === "owner" && member.userId !== userId,
    );
    if (membership.role === "owner" && otherOwners.length === 0) {
      throw new Error(
        "This user is the last owner of a shared workspace — transfer ownership or delete it first.",
      );
    }
    await controlDb
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, membership.workspaceId),
          eq(workspaceMembers.userId, userId),
        ),
      );
  }
  // Detach authored workspaces that survive (the user left them earlier).
  await controlDb
    .update(workspaces)
    .set({ createdBy: null })
    .where(eq(workspaces.createdBy, userId));
}

/** Admin force-delete: ownership rules, then the user row (sessions cascade). */
export async function deleteUserAccount(userId: string): Promise<void> {
  await releaseUserOwnerships(userId);
  await controlDb.delete(users).where(eq(users.id, userId));
}
