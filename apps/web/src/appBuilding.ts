import { useQuery } from "@tanstack/react-query";
import { type Access, tableIdsOf, useAccess } from "./access";
import { api } from "./api";
import { useBuildMode } from "./buildMode";

/**
 * Everything a screen inside an app needs to decide what to show: what the
 * reader may do (access.ts), and whether they are building right now
 * (buildMode.ts).
 *
 * One hook because the two are only ever asked together, and because three
 * screens ask — the app, its dashboards, and the breadcrumb above both — and
 * they have to agree. The queries behind it are the ones those screens run
 * anyway, under the same keys, so asking costs nothing extra.
 */
export function useAppBuilding(
  workspaceId: string | undefined,
  appId: string | undefined,
): {
  access: Access;
  /** May this person build this app at all — i.e. is there a switch to show. */
  canBuild: boolean;
  /** Are they building it right now. */
  building: boolean;
  setBuilding: (on: boolean) => void;
} {
  const access = useAccess(workspaceId);
  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId as string, appId as string),
    enabled: Boolean(workspaceId && appId),
  });
  const tableIds = tableIdsOf(types.data ?? []);
  const canBuild = appId ? access.canBuild(appId, tableIds) : false;
  const { building, setBuilding } = useBuildMode(appId, {
    canBuild,
    empty: types.isSuccess ? tableIds.length === 0 : undefined,
  });
  return { access, canBuild, building, setBuilding };
}
