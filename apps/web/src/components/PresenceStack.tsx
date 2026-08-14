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
  activity,
}: {
  workspaceId: string;
  userIds: string[];
  /**
   * #12's last piece — what each of them is doing, by user id. On a record
   * that is the field they hold; anywhere else it is left out and the stack
   * says only who is here, as it always has.
   *
   * The stack answered "who" and the 🔒 chips answered "where", and on a form
   * with twenty fields the reader had to hunt between the two. This joins
   * them at the point somebody is already looking.
   */
  activity?: Record<string, string | undefined>;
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
      title={t("presence.here", {
        names: userIds
          .map((userId) => {
            // No `activity` at all — a table, say — reads exactly as before.
            // With it, everybody gets a label, including the ones holding
            // nothing: "Ana, Bob — Notes" would read as though Ana were in
            // Notes too.
            if (!activity) return nameOf(userId);
            const where = activity[userId];
            return where
              ? t("presence.inField", { name: nameOf(userId), field: where })
              : t("presence.reading", { name: nameOf(userId) });
          })
          .join(", "),
      })}
    >
      {shown.map((userId) => {
        const member = members.data?.find((candidate) => candidate.userId === userId);
        return (
          <span
            key={userId}
            className="relative -ml-1.5 first:ml-0 rounded-full ring-2 ring-white dark:ring-gray-900"
          >
            <Avatar name={member?.name} email={member?.email} image={member?.image} size={22} />
            {/* The one thing worth seeing without hovering: reading and typing
              are different risks, and on a phone there is no hover to give.
              A dot rather than a ✏️ — at 8px an emoji is a smudge. It carries
              no label of its own because the field name is in the stack's
              title, and a second tooltip inside the first would win the
              pointer and say less. */}
            {activity?.[userId] && (
              <span
                aria-hidden="true"
                data-testid="presence-editing"
                className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-gray-900"
              />
            )}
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
