import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { api, slugify } from "./api";
import { authClient, useSession } from "./auth-client";

/**
 * B29 — "install this" from the public marketplace: mirrors
 * `useTemplateLauncher` (M32). A signed-out visitor gets an anonymous
 * account (claimable later), their first workspace is used or created, and
 * the listing installs into it via the dedicated marketplace install route
 * (which remaps every id and bumps the listing's install count) — the
 * source app and its data are never touched.
 */
export function useMarketplaceLauncher() {
  const navigate = useNavigate();
  const session = useSession();

  const launch = useMutation({
    mutationFn: async (listingId: string) => {
      if (!session.data) {
        const guest = await authClient.signIn.anonymous();
        if (guest.error) throw new Error(guest.error.message ?? "could not start a session");
      }
      const workspaces = await api.workspaces();
      const workspace =
        workspaces[0] ??
        (await api.createWorkspace({
          name: "My workspace",
          slug: `${slugify("my workspace")}-${Math.random().toString(36).slice(2, 8)}`,
        }));
      const application = await api.installMarketplaceListing(workspace.id, listingId);
      return { workspaceId: workspace.id, appId: application.id };
    },
    onSuccess: ({ workspaceId, appId }) =>
      void navigate({ to: "/w/$workspaceId/a/$appId", params: { workspaceId, appId } }),
  });

  return {
    launch: (listingId: string) => launch.mutate(listingId),
    pending: launch.isPending,
    error: launch.error,
    signedIn: Boolean(session.data),
  };
}
