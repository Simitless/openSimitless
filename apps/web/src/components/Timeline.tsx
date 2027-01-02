import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api, type TimelineItem } from "../api";
import { useT } from "../i18n";
import { authorOf } from "./authorOf";
import { renderBody } from "./CommentsPanel";

const KINDS = ["change", "comment", "email", "related"] as const;
const FILTER_LABELS = {
  change: "timeline.changes",
  comment: "timeline.comments",
  email: "timeline.emails",
  related: "timeline.related",
} as const;
const ICONS = { change: "✎", comment: "💬", email: "✉", related: "🔗" };
const ACTIONS: Record<string, "timeline.created" | "timeline.restored"> = {
  created: "timeline.created",
  restored: "timeline.restored",
};

const OPEN_KEY = "simitless.timelineOpen";

/** Storage is refused in a private window; the section just starts closed. */
function wasOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * B168 — what happened around this record, newest first.
 *
 * Closed until somebody opens it, and then open on every record: a person who
 * works from timelines works from all of them, and one who does not should not
 * wait for one with every record they look at.
 *
 * The history section below it stays: that is where a version is restored.
 */
export default function Timeline({
  workspaceId,
  appId,
  entryId,
  typeId,
  placed = false,
}: {
  workspaceId: string;
  appId: string;
  entryId: string;
  typeId: string;
  /** In a block of a laid-out page (B178), which has the heading and does the folding. */
  placed?: boolean;
}) {
  const t = useT();
  const [unfolded, setOpen] = useState(wasOpen);
  const open = placed || unfolded;
  const [kind, setKind] = useState<(typeof KINDS)[number] | null>(null);
  const timeline = useInfiniteQuery({
    queryKey: ["entries", workspaceId, appId, "timeline", entryId, kind],
    queryFn: ({ pageParam }) =>
      api.timeline(workspaceId, appId, entryId, {
        typeId,
        ...(kind ? { kinds: kind } : {}),
        ...(pageParam ? { before: pageParam } : {}),
      }),
    initialPageParam: "",
    getNextPageParam: (page) => page.next,
    enabled: open,
  });
  const items = timeline.data?.pages.flatMap((page) => page.items) ?? [];

  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(OPEN_KEY, open ? "0" : "1");
    } catch {
      // Not remembered, and nothing else is lost.
    }
  };

  return (
    <section className={placed ? "" : "mb-6"} data-testid="timeline">
      {!placed && (
        <button
          className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          type="button"
          aria-expanded={open}
          onClick={toggle}
        >
          {open ? "▾" : "▸"} {t("timeline.title")}
        </button>
      )}
      {open && (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {([null, ...KINDS] as const).map((option) => (
              <button
                key={option ?? "all"}
                type="button"
                aria-pressed={kind === option}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${
                  kind === option
                    ? "border-indigo-400 bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                    : "text-gray-500 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-800"
                }`}
                onClick={() => setKind(option)}
              >
                {t(option ? FILTER_LABELS[option] : "timeline.all")}
              </button>
            ))}
          </div>
          {timeline.error && <p className="text-red-600 text-sm">{timeline.error.message}</p>}
          <ol
            className={`border-gray-200 border-l-2 dark:border-gray-700 ${placed ? "ml-3" : "text-sm"}`}
          >
            {items.map((item) => (
              <li
                key={`${item.kind}:${item.id}`}
                className="relative pb-4 pl-6"
                data-testid={`timeline-${item.kind}`}
              >
                <span
                  aria-hidden
                  className="-left-3 absolute flex h-6 w-6 items-center justify-center rounded-full border bg-white text-xs dark:bg-gray-900"
                >
                  {ICONS[item.kind]}
                </span>
                <Event item={item} workspaceId={workspaceId} appId={appId} />
              </li>
            ))}
          </ol>
          {timeline.data && items.length === 0 && (
            <p className="text-gray-500 text-sm dark:text-gray-400">{t("timeline.empty")}</p>
          )}
          {timeline.hasNextPage && (
            <button
              className="text-blue-600 text-sm hover:underline disabled:opacity-50"
              type="button"
              disabled={timeline.isFetchingNextPage}
              onClick={() => void timeline.fetchNextPage()}
            >
              {t("timeline.earlier")}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Event({
  item,
  workspaceId,
  appId,
}: {
  item: TimelineItem;
  workspaceId: string;
  appId: string;
}) {
  const t = useT();
  const at = new Date(item.at);
  const when =
    item.kind === "related" && item.dayOnly
      ? // A day has no time zone: midnight UTC is the day before in New York.
        at.toLocaleDateString(undefined, { timeZone: "UTC" })
      : at.toLocaleString();
  // Nobody is named for an import, whose rows have no author.
  const who =
    item.kind === "related" || item.by.kind === "system"
      ? ""
      : authorOf({ changedByKind: item.by.kind, changedByLabel: item.by.label }, t);
  return (
    <>
      <p className="text-gray-500 text-xs dark:text-gray-400">
        {when}
        {who && ` · ${who}`}
      </p>
      {item.kind === "change" && (
        <>
          <p>{t(ACTIONS[item.action] ?? "timeline.changed")}</p>
          <ul>
            {item.changes.map((change, index) => (
              // Two fields can share a name, and the list never reorders.
              <li key={index}>
                <span className="text-gray-500 dark:text-gray-400">{change.field}</span>
                {change.to !== undefined && (
                  <>
                    {": "}
                    {change.from && (
                      <>
                        <del className="text-gray-500 dark:text-gray-400">{change.from}</del>
                        {" → "}
                      </>
                    )}
                    {change.to || <em>{t("timeline.emptied")}</em>}
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {item.kind === "comment" && <p className="whitespace-pre-wrap">{renderBody(item.body)}</p>}
      {item.kind === "email" && <Email item={item} />}
      {item.kind === "related" && (
        <p>
          <span className="text-gray-500 dark:text-gray-400">{item.tableName}: </span>
          <Link
            className="text-blue-600 hover:underline"
            to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
            params={{ workspaceId, appId, typeId: item.typeId, entryId: item.id }}
          >
            {item.label}
          </Link>
        </p>
      )}
    </>
  );
}

function Email({ item }: { item: Extract<TimelineItem, { kind: "email" }> }) {
  const t = useT();
  const { message } = item;
  return (
    <>
      {message ? (
        <details>
          <summary className="cursor-pointer">
            {t("timeline.emailTo", { address: message.to })}: {message.subject}
          </summary>
          <p className="mt-1 whitespace-pre-wrap rounded border p-2">{message.body}</p>
        </details>
      ) : (
        <p>{t("timeline.emailHidden")}</p>
      )}
      {message && message.files.length > 0 && (
        <p className="text-gray-500 text-xs dark:text-gray-400">📎 {message.files.join(", ")}</p>
      )}
      {item.status === "failed" && (
        <p className="text-red-600 text-xs">
          {t("timeline.emailFailed")}
          {message?.error && `: ${message.error}`}
        </p>
      )}
      {item.status === "logged" && (
        <p className="text-amber-700 text-xs dark:text-amber-400">{t("timeline.emailLogged")}</p>
      )}
    </>
  );
}
