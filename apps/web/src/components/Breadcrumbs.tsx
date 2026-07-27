import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { api } from "../api";
import { EntityIcon } from "../icons";

/**
 * M43 (legacy pageBreadcrumbs): workspace / app trail under the header.
 * Renders nothing on top-level pages.
 */
export default function Breadcrumbs() {
  const params = useParams({ strict: false }) as { workspaceId?: string; appId?: string };
  const workspaces = useQuery({
    queryKey: ["workspaces"],
    queryFn: api.workspaces,
    enabled: Boolean(params.workspaceId),
  });
  const applications = useQuery({
    queryKey: ["applications", params.workspaceId],
    queryFn: () => api.applications(params.workspaceId!),
    enabled: Boolean(params.workspaceId && params.appId),
  });
  if (!params.workspaceId) return null;
  const workspace = workspaces.data?.find((candidate) => candidate.id === params.workspaceId);
  const application = applications.data?.find((candidate) => candidate.id === params.appId);

  return (
    <nav className="mx-auto -mt-3 mb-3 flex max-w-6xl items-center gap-1 px-4 text-sm text-gray-400 sm:px-6">
      <Link className="hover:text-gray-600 hover:underline dark:hover:text-gray-200" to="/">
        ⌂
      </Link>
      <span>/</span>
      <Link
        className="hover:text-gray-600 hover:underline dark:hover:text-gray-200"
        to="/w/$workspaceId"
        params={{ workspaceId: params.workspaceId }}
      >
        <EntityIcon
          icon={workspace?.settings?.icon}
          imageUrl={workspace?.settings?.iconUrl}
          size={16}
          className="mr-1"
        />
        {workspace?.name ?? "…"}
      </Link>
      {params.appId && (
        <>
          <span>/</span>
          <Link
            className="hover:text-gray-600 hover:underline dark:hover:text-gray-200"
            to="/w/$workspaceId/a/$appId"
            params={{ workspaceId: params.workspaceId, appId: params.appId }}
          >
            <EntityIcon
              icon={application?.icon}
              imageUrl={application?.config?.iconUrl}
              size={16}
              className="mr-1"
            />
            {application?.name ?? "…"}
          </Link>
        </>
      )}
    </nav>
  );
}
