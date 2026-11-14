import { useQuery } from "@tanstack/react-query";
import { api, OBJECT_KIND, type WorkspaceAccess } from "./api";

/**
 * What the person at the screen may do — so the screen can stop offering the
 * rest.
 *
 * The server has always enforced capabilities (packages/core/src/
 * capabilities.ts): a member cannot change a schema, a viewer cannot write.
 * The screen did not know. Everybody was shown "New data type", Schema,
 * Settings, Create app and Invite, and the ones who could not use them learned
 * that from a 403. Most people who open an app are there to use it, will never
 * change it and are not allowed to; for them every one of those controls was
 * noise at best and a dead end at worst.
 *
 * This is display only. Hiding a button is not a permission, and nothing here
 * is consulted by anything that writes — the route still decides.
 */

/**
 * The capabilities that make somebody a *builder* of an app: holding any one
 * of them is what earns the "Edit app" switch (buildMode.ts). Listed rather
 * than derived from a scope, because "can change how the app is put together"
 * is a product notion, and `data.import` — scoped to data — is not it.
 */
export const BUILD_CAPABILITIES = [
  "schema.edit",
  "app.edit",
  "dashboard.edit",
  "workflow.edit",
  "app.smtp",
  "portal.manage",
  "connector.manage",
] as const;

/** Nobody is refused anything while the answer is still loading — see `can`. */
const NOTHING: WorkspaceAccess = { role: "viewer", capabilities: [], scoped: {} };

export interface Access {
  /** False until the server has answered. */
  ready: boolean;
  role: string;
  /**
   * Does the caller hold `capability` here? `appId` and `typeId` widen the
   * question to grants scoped to that app or that table (M56 P2).
   *
   * False while loading. A control that appears a moment late is a flicker; a
   * control that appears and then vanishes under the pointer is a misclick on
   * whatever took its place.
   */
  can: (capability: string, scope?: { appId?: string; typeId?: string | null }) => boolean;
  /** Does the caller hold any building capability anywhere in this app? */
  canBuild: (appId: string, tableIds?: readonly string[]) => boolean;
}

/** The pure half: `access.test.ts` covers it without a query client. */
export function accessFrom(access: WorkspaceAccess | undefined): Access {
  const { role, capabilities, scoped } = access ?? NOTHING;
  const everywhere = new Set(capabilities);
  const can: Access["can"] = (capability, scope) => {
    if (everywhere.has(capability)) return true;
    if (scope?.appId && scoped[`app:${scope.appId}`]?.includes(capability)) return true;
    if (scope?.typeId && scoped[`type:${scope.typeId}`]?.includes(capability)) return true;
    return false;
  };
  return {
    ready: access !== undefined,
    role,
    can,
    canBuild: (appId, tableIds = []) =>
      BUILD_CAPABILITIES.some(
        (capability) =>
          can(capability, { appId }) || tableIds.some((typeId) => can(capability, { typeId })),
      ),
  };
}

export function useAccess(workspaceId: string | undefined): Access {
  const access = useQuery({
    queryKey: ["workspaces", workspaceId, "access"],
    queryFn: () => api.workspaceAccess(workspaceId as string),
    enabled: Boolean(workspaceId),
  });
  return accessFrom(access.data);
}

/** The ids of an app's top-level tables, from the type tree. */
export function tableIdsOf(
  types: readonly { id: string; kind: string; parentId: string | null }[],
) {
  return types
    .filter((node) => node.kind === OBJECT_KIND && node.parentId === null)
    .map((node) => node.id);
}
