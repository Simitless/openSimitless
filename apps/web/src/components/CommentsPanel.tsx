import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { api, type Comment, type Member } from "../api";

/**
 * M60 P2 — the comment thread on a record, and therefore on a page.
 *
 * One component for both, because a page *is* a record. The notebook's
 * "should this section stay?" and the CRM's "chased them again on Tuesday" are
 * the same feature, and building them separately would have been two.
 */

/** The stored token shape — kept in step with `modules/mentions.ts`. */
const MENTION = /@\[([^\]]{1,200})\]\(([^)\s]{1,120})\)/g;

/**
 * A body as the reader sees it.
 *
 * The store holds `@[Ada](user:usr_01…)`; nobody should ever read that. The
 * label is what was true when it was written and is shown as such — renaming
 * somebody does not rewrite what was said about them, which is the reason the
 * label is stored beside the id rather than resolved on the way out.
 *
 * Plain text throughout, split into React nodes rather than assembled into
 * HTML: a comment is the one place in the product where a stranger's words are
 * displayed to a colleague, and there is nothing here for a sanitiser to get
 * wrong because no markup is ever built.
 */
export function renderBody(body: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let at = 0;
  for (const match of body.matchAll(MENTION)) {
    const start = match.index ?? 0;
    if (start > at) nodes.push(body.slice(at, start));
    nodes.push(
      <span
        key={`${start}-${match[2]}`}
        className="rounded bg-blue-50 px-1 font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300"
      >
        @{match[1]}
      </span>,
    );
    at = start + match[0].length;
  }
  if (at < body.length) nodes.push(body.slice(at));
  return nodes;
}

/** `@` followed by the part of a name typed so far, at the caret. */
function mentionQuery(text: string, caret: number): { at: number; term: string } | null {
  const upto = text.slice(0, caret);
  const at = upto.lastIndexOf("@");
  if (at === -1) return null;
  const term = upto.slice(at + 1);
  // A space ends it, and so does a completed token — otherwise the picker
  // reopens over text somebody has finished writing.
  if (/[\s\]()]/.test(term) || term.length > 40) return null;
  return { at, term };
}

function Composer({
  members,
  pending,
  placeholder,
  onSubmit,
}: {
  members: Member[];
  pending: boolean;
  placeholder: string;
  onSubmit: (body: string) => void;
}) {
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const query = mentionQuery(text, caret);
  const matches = query
    ? members
        .filter((member) => member.name.toLowerCase().includes(query.term.toLowerCase()))
        .slice(0, 5)
    : [];

  const pick = (member: Member) => {
    if (!query) return;
    // The label rides along with the id: see `renderBody`.
    const token = `@[${member.name.replaceAll("]", ")")}](user:${member.userId}) `;
    setText(`${text.slice(0, query.at)}${token}${text.slice(caret)}`);
  };

  return (
    <div className="mt-2">
      <textarea
        className="w-full rounded-lg border px-2 py-1.5 text-sm"
        rows={2}
        placeholder={placeholder}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setCaret(event.target.selectionStart ?? event.target.value.length);
        }}
        onKeyUp={(event) => setCaret(event.currentTarget.selectionStart ?? 0)}
        onClick={(event) => setCaret(event.currentTarget.selectionStart ?? 0)}
      />
      {matches.length > 0 && (
        <ul className="mb-1 flex flex-wrap gap-1" data-testid="mention-picker">
          {matches.map((member) => (
            <li key={member.userId}>
              <button
                type="button"
                className="rounded-full border px-2 py-0.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-800"
                onClick={() => pick(member)}
              >
                @{member.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="rounded-lg bg-blue-600 px-3 py-1 text-sm text-white disabled:opacity-50"
        disabled={pending || text.trim() === ""}
        onClick={() => {
          onSubmit(text.trim());
          setText("");
        }}
      >
        Comment
      </button>
    </div>
  );
}

export default function CommentsPanel({
  workspaceId,
  appId,
  entryId,
  typeId,
  currentUserId,
  isAdmin = false,
  placed = false,
}: {
  workspaceId: string;
  appId: string;
  entryId: string;
  typeId: string;
  currentUserId: string | null;
  isAdmin?: boolean;
  /** In a block of a laid-out page (B178), which has the heading. */
  placed?: boolean;
}) {
  const queryClient = useQueryClient();
  const key = ["comments", workspaceId, appId, entryId];
  const thread = useQuery({
    queryKey: key,
    queryFn: () => api.comments(workspaceId, appId, entryId, typeId),
  });
  const members = useQuery({
    queryKey: ["members", workspaceId],
    queryFn: () => api.members(workspaceId),
  });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: key });
    // B168: the timeline above the thread shows it too.
    void queryClient.invalidateQueries({
      queryKey: ["entries", workspaceId, appId, "timeline", entryId],
    });
  };

  const add = useMutation({
    mutationFn: (input: { body: string; parentId?: string }) =>
      api.addComment(workspaceId, appId, entryId, { typeId, ...input }),
    onSuccess: invalidate,
  });
  const resolve = useMutation({
    mutationFn: (input: { id: string; resolved: boolean }) =>
      api.resolveComment(workspaceId, appId, input.id, input.resolved),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteComment(workspaceId, appId, id),
    onSuccess: invalidate,
  });

  const [replyTo, setReplyTo] = useState<string | null>(null);
  const all = thread.data ?? [];
  const roots = all.filter((comment) => !comment.parentId);
  const repliesTo = (id: string) => all.filter((comment) => comment.parentId === id);
  const mine = (comment: Comment) => comment.authorId === currentUserId;

  const line = (comment: Comment, isReply: boolean) => (
    <li
      key={comment.id}
      className={`${isReply ? "ml-6 border-l pl-3" : ""} ${comment.resolvedAt ? "opacity-60" : ""}`}
    >
      <div className="flex flex-wrap items-baseline gap-2 text-xs text-gray-500">
        <span className="font-medium text-gray-700 dark:text-gray-200">{comment.authorName}</span>
        <span>{new Date(comment.createdAt).toLocaleString()}</span>
        {comment.resolvedAt && <span className="text-green-700">resolved</span>}
      </div>
      <p className="whitespace-pre-wrap text-sm">{renderBody(comment.body)}</p>
      <div className="mb-2 flex gap-3 text-xs text-gray-500 dark:text-gray-400">
        {!isReply && (
          <button type="button" className="hover:underline" onClick={() => setReplyTo(comment.id)}>
            Reply
          </button>
        )}
        {!isReply && (
          <button
            type="button"
            className="hover:underline"
            onClick={() => resolve.mutate({ id: comment.id, resolved: !comment.resolvedAt })}
          >
            {comment.resolvedAt ? "Reopen" : "Resolve"}
          </button>
        )}
        {(mine(comment) || isAdmin) && (
          <button
            type="button"
            className="hover:text-red-600 dark:text-red-400 hover:underline"
            onClick={() => remove.mutate(comment.id)}
          >
            Delete
          </button>
        )}
      </div>
      {replyTo === comment.id && (
        <Composer
          members={members.data ?? []}
          pending={add.isPending}
          placeholder="Reply…"
          onSubmit={(body) => {
            add.mutate({ body, parentId: comment.id });
            setReplyTo(null);
          }}
        />
      )}
    </li>
  );

  return (
    <section className={placed ? "" : "mt-6 border-t pt-4"} data-testid="comments">
      {!placed && (
        <h3 className="mb-2 font-semibold text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">
          Comments{all.length > 0 ? ` (${all.length})` : ""}
        </h3>
      )}
      {thread.isLoading && <p className="text-gray-500 dark:text-gray-400 text-sm">Loading…</p>}
      {!thread.isLoading && roots.length === 0 && (
        <p className="text-gray-500 dark:text-gray-400 text-sm">
          Nothing yet. Type <code>@</code> to mention somebody.
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {roots.map((root) => (
          <Fragment key={root.id}>
            {line(root, false)}
            {repliesTo(root.id).map((reply) => line(reply, true))}
          </Fragment>
        ))}
      </ul>
      <Composer
        members={members.data ?? []}
        pending={add.isPending}
        placeholder="Say something… @ to mention"
        onSubmit={(body) => add.mutate({ body })}
      />
      {add.isError && <p className="mt-1 text-red-600 text-xs">{add.error.message}</p>}
    </section>
  );
}
