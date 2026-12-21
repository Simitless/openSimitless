import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/**
 * B156 — where a workspace's public pages are served, when the deployment
 * has a domain for public apps: from the workspace list every member's
 * browser already holds, so asking costs no request of its own.
 */
export function useAppsOrigin(workspaceId: string): string | null {
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });
  return workspaces.data?.find((workspace) => workspace.id === workspaceId)?.appsOrigin ?? null;
}
