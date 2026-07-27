import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { api, slugify } from "./api";
import { authClient, useSession } from "./auth-client";

/**
 * M32 — "use this template" from a public page: turn a visitor into a working
 * app in one click.
 *
 * A signed-out visitor gets an anonymous account (the legacy guest flow —
 * claimable later by signing up, keeping their workspaces); a first workspace
 * is created if they have none; the template's definition then goes through
 * the ordinary import path, which remaps every id. The result is a real app,
 * not a sandbox — which is the point of the demo.
 */
export function useTemplateLauncher() {
  const navigate = useNavigate();
  const session = useSession();

  const launch = useMutation({
    mutationFn: async (slug: string) => {
      if (!session.data) {
        const guest = await authClient.signIn.anonymous();
        if (guest.error) throw new Error(guest.error.message ?? "could not start a session");
      }
      const workspaces = await api.workspaces();
      // Globally-unique slug: two visitors starting from the same template
      // must not collide on "my-workspace".
      const workspace =
        workspaces[0] ??
        (await api.createWorkspace({
          name: "My workspace",
          slug: `${slugify("my workspace")}-${Math.random().toString(36).slice(2, 8)}`,
        }));
      const definition = await api.templateDefinition(slug);
      const application = await api.importApplication(workspace.id, definition);
      return { workspaceId: workspace.id, appId: application.id };
    },
    onSuccess: ({ workspaceId, appId }) =>
      void navigate({ to: "/w/$workspaceId/a/$appId", params: { workspaceId, appId } }),
  });

  return {
    launch: (slug: string) => launch.mutate(slug),
    pending: launch.isPending,
    error: launch.error,
    signedIn: Boolean(session.data),
  };
}
