import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useT } from "../i18n";
import { Avatar } from "./Avatar";

/**
 * #12 P2 — the avatar stack of colleagues on this screen.
 *
 * Overlapped avatars, named on hover, capped at four with a "+N" so a busy
 * table's header does not become a face parade. Renders nothing when nobody
 * else is here: an empty container that reserves space would make every
 * solitary screen look like it lost something.
 */
export default function PresenceStack({
  workspaceId,
  userIds,
}: {
  workspaceId: string;
  userIds: string[];
}) {
  const t = useT();
  // Shares the members cache every other collaborator surface uses, so this
  // adds no fetch of its own.
  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
    enabled: userIds.length > 0,
    staleTime: 60_000,
  });
  if (userIds.length === 0) return null;

  const shown = userIds.slice(0, 4);
  const overflow = userIds.length - shown.length;
  const nameOf = (userId: string) => {
    const member = members.data?.find((candidate) => candidate.userId === userId);
    return member?.name || member?.email || t("presence.someone");
  };

  return (
    <span
      className="inline-flex items-center"
      data-testid="presence-stack"
      title={t("presence.here", { names: userIds.map(nameOf).join(", ") })}
    >
      {shown.map((userId) => {
        const member = members.data?.find((candidate) => candidate.userId === userId);
        return (
          <span
            key={userId}
            className="-ml-1.5 first:ml-0 rounded-full ring-2 ring-white dark:ring-gray-900"
          >
            <Avatar name={member?.name} email={member?.email} image={member?.image} size={22} />
          </span>
        );
      })}
      {overflow > 0 && (
        <span className="-ml-1.5 rounded-full bg-gray-200 px-1.5 py-0.5 text-xs text-gray-600 ring-2 ring-white dark:bg-gray-700 dark:text-gray-200 dark:ring-gray-900">
          +{overflow}
        </span>
      )}
    </span>
  );
}
