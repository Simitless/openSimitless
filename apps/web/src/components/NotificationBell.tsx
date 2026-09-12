import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";

export default function NotificationBell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const t = useT();
  const [open, setOpen] = useState(false);

  const notifications = useQuery({
    queryKey: ["notifications"],
    // Wrapped, not passed by reference: react-query hands the query context to
    // its `queryFn`, which would land in the options argument.
    queryFn: () => api.notifications(),
  });
  const unread = (notifications.data ?? []).filter((n) => !n.readAt).length;

  const markAll = useMutation({
    mutationFn: api.markAllNotificationsRead,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markOne = useMutation({
    mutationFn: (notificationId: string) => api.markNotificationRead(notificationId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <span className="relative">
      <button
        className="relative text-lg"
        type="button"
        title={t("shell.notifications")}
        /* The label, not just the tooltip: the button's only content is an
           emoji, so without this a screen reader announces "bell" and a test
           can only find it by the glyph. */
        aria-label={t("shell.notifications")}
        onClick={() => setOpen((previous) => !previous)}
      >
        🔔
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1 rounded-full bg-red-500 px-1 text-[0.625rem] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-8 z-20 w-80 rounded-lg border bg-white shadow-lg">
          <div className="flex items-center justify-between border-b px-3 py-2 text-sm">
            <span className="font-semibold">{t("shell.notifications")}</span>
            <button
              className="text-xs text-blue-600 hover:underline"
              type="button"
              onClick={() => markAll.mutate()}
            >
              {t("shell.markAllRead")}
            </button>
          </div>
          <ul className="max-h-80 divide-y overflow-y-auto text-sm">
            {(notifications.data ?? []).map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  className={`block w-full border-l-2 px-3 py-2 text-left hover:bg-gray-50 ${
                    notification.readAt ? "text-gray-500 dark:text-gray-400" : ""
                  } ${
                    // B24 severity accents (legacy critical/info/success).
                    notification.severity === "critical"
                      ? "border-red-500"
                      : notification.severity === "success"
                        ? "border-green-500"
                        : "border-transparent"
                  }`}
                  onClick={() => {
                    markOne.mutate(notification.id);
                    setOpen(false);
                    if (notification.link) void navigate({ to: notification.link });
                  }}
                >
                  {notification.severity === "critical" && (
                    <span className="mr-1" title="critical">
                      ⚠️
                    </span>
                  )}
                  {notification.title}
                  <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                    {new Date(notification.createdAt).toLocaleString()}
                  </span>
                </button>
              </li>
            ))}
            {notifications.data?.length === 0 && (
              <li className="px-3 py-4 text-gray-500 dark:text-gray-400">
                {t("shell.noNotifications")}
              </li>
            )}
          </ul>
          {/* B32: the bell is for glancing; everything older lives on the page,
              which is also the only place a reply can be written. */}
          <Link
            to="/notifications"
            className="block border-t px-3 py-2 text-center text-blue-600 text-sm hover:underline"
            data-testid="see-all-notifications"
            onClick={() => setOpen(false)}
          >
            See all notifications
          </Link>
        </div>
      )}
    </span>
  );
}
