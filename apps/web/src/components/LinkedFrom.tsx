import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { api } from "../api";

/**
 * M60 P2 — "Linked from": the other end of a reference somebody wrote.
 *
 * Distinct from the "Referenced by" section above it, which lists relation
 * values — data a table was designed to hold. This lists prose: a page that
 * embeds this record, a comment that mentioned it. The two are kept apart on
 * screen because a reader asking "what does this belong to?" and one asking
 * "who has written about this?" are asking different questions.
 *
 * Absent rather than empty when there is nothing: an empty "Linked from" on
 * every record in the product would be a heading that means nothing, and this
 * panel's whole value is that seeing it means something exists.
 */
export default function LinkedFrom({
  workspaceId,
  appId,
  entryId,
  typeId,
}: {
  workspaceId: string;
  appId: string;
  entryId: string;
  typeId: string;
}) {
  const links = useQuery({
    queryKey: ["linked-from", workspaceId, appId, entryId],
    queryFn: () => api.linkedFrom(workspaceId, appId, entryId, typeId),
  });
  const rows = links.data ?? [];
  if (rows.length === 0) return null;

  return (
    <section className="mt-6 border-t pt-4" data-testid="linked-from">
      <h3 className="mb-2 font-semibold text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
        Linked from ({rows.length})
      </h3>
      <ul className="flex flex-col gap-1 text-sm">
        {rows.map((link) => (
          <li key={link.entryId}>
            {/* A page has a screen of its own; anything else opens as a record
                inside its table. */}
            {link.isPage ? (
              <Link
                className="text-blue-600 hover:underline"
                to="/w/$workspaceId/a/$appId/pages/$pageId"
                params={{ workspaceId, appId, pageId: link.entryId }}
              >
                ▤ {link.label}
              </Link>
            ) : (
              <Link
                className="text-blue-600 hover:underline"
                to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
                params={{ workspaceId, appId, typeId: link.typeId, entryId: link.entryId }}
              >
                {link.label}
              </Link>
            )}
            {link.viaComment && (
              <span className="ml-2 text-gray-500 dark:text-gray-400 text-xs">in a comment</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
