import { formatDate } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api, type Notification } from "../api";
import { type DisplayPrefs, dateFormatOf } from "../displayPrefs";

/**
 * B32 — the full notifications history, and somewhere to answer from.
 *
 * The bell shows the most recent handful and is built for glancing. Anything
 * older than that had no home: no way to scroll back, no way to re-read
 * something already dismissed, and no way to respond to a person who had
 * clearly written *to* you.
 */

/** Colour by severity, matching the bell's vocabulary (B24 statuses). */
const SEVERITY_STYLE: Record<string, string> = {
  critical: "border-l-4 border-l-red-500",
  success: "border-l-4 border-l-green-500",
  info: "",
};

function ReplyBox({ notification }: { notification: Notification }) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);

  const send = useMutation({
    mutationFn: () => api.replyToNotification(notification.id, body),
    onSuccess: () => {
      setBody("");
      setSent(true);
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const who = notification.fromName || notification.fromEmail || "them";
  return (
    <form
      className="mt-2 flex flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (body.trim()) send.mutate();
      }}
    >
      <label className="sr-only" htmlFor={`reply-${notification.id}`}>
        Reply to {who}
      </label>
      <textarea
        id={`reply-${notification.id}`}
        className="min-h-9 flex-1 rounded border px-2 py-1 text-sm"
        rows={1}
        placeholder={`Reply to ${who}…`}
        value={body}
        data-testid="reply-body"
        onChange={(event) => {
          setBody(event.target.value);
          setSent(false);
        }}
      />
      <button
        type="submit"
        className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
        disabled={send.isPending || body.trim() === ""}
        data-testid="send-reply"
      >
        Reply
      </button>
      {sent && <p className="w-full text-xs text-green-700">Sent.</p>}
      {send.isError && <p className="w-full text-xs text-red-600">{send.error.message}</p>}
    </form>
  );
}

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const prefs = useQuery({ queryKey: ["me", "prefs"], queryFn: api.mePrefs });
  const dateFormat = dateFormatOf((prefs.data?.displayPrefs ?? {}) as DisplayPrefs);

  const notifications = useQuery({
    queryKey: ["notifications", { unreadOnly }],
    queryFn: () => api.notifications({ unread: unreadOnly, limit: 200 }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const markRead = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: invalidate,
  });
  const markAll = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: invalidate,
  });

  const rows = notifications.data ?? [];
  const unreadCount = rows.filter((row) => row.readAt === null).length;

  return (
    <div className="mx-auto mt-10 max-w-2xl px-4">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <div className="flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={unreadOnly}
              data-testid="unread-only"
              onChange={(event) => setUnreadOnly(event.target.checked)}
            />
            Unread only
          </label>
          <button
            type="button"
            className="rounded-lg border px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50"
            disabled={markAll.isPending || unreadCount === 0}
            data-testid="mark-all-read"
            onClick={() => markAll.mutate()}
          >
            Mark all read
          </button>
        </div>
      </div>

      {notifications.isLoading && <p className="text-gray-500 dark:text-gray-400">Loading…</p>}
      {notifications.isError && <p className="text-red-600">{notifications.error.message}</p>}
      {notifications.isSuccess && rows.length === 0 && (
        <p className="rounded-lg border border-dashed p-8 text-center text-gray-500">
          {unreadOnly ? "Nothing unread." : "No notifications yet."}
        </p>
      )}

      <ul className="space-y-2">
        {rows.map((notification) => (
          <li
            key={notification.id}
            data-testid="notification-row"
            className={`rounded-lg border p-3 ${SEVERITY_STYLE[notification.severity ?? "info"] ?? ""} ${
              notification.readAt === null ? "bg-blue-50/50 dark:bg-blue-900/10" : ""
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">
                {notification.title}
                {notification.readAt === null && (
                  <span className="ml-2 align-middle text-blue-600 text-xs">● unread</span>
                )}
              </p>
              <span className="text-gray-500 dark:text-gray-400 text-xs">
                {formatDate(new Date(notification.createdAt), dateFormat)}
              </span>
            </div>
            {notification.body && (
              <p className="mt-1 whitespace-pre-wrap text-gray-600 text-sm dark:text-gray-300">
                {notification.body}
              </p>
            )}
            {(notification.fromName || notification.fromEmail) && (
              <p className="mt-1 text-gray-500 text-xs">
                from {notification.fromName || notification.fromEmail}
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              {notification.link && (
                <Link to={notification.link} className="text-blue-600 hover:underline">
                  Open
                </Link>
              )}
              {notification.readAt === null && (
                <button
                  type="button"
                  className="text-gray-500 hover:underline"
                  data-testid="mark-read"
                  onClick={() => markRead.mutate(notification.id)}
                >
                  Mark read
                </button>
              )}
            </div>

            {/* Only where somebody is actually on the other end. */}
            {notification.fromUserId && <ReplyBox notification={notification} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
