import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";
import { Avatar } from "./Avatar";

/**
 * B47 — "Who is working": the admin's view of live editing in one app.
 *
 * B46's avatar stack answers "who else is on MY screen". This answers the
 * question an admin actually has, which is the opposite one: *somebody* is
 * holding a field I need and I do not know who or where. Since B44 a drafted
 * field renews its claim for as long as the editor stays open, so a form left
 * open over lunch holds a field until that laptop closes — the TTL never gets
 * a chance to expire it. Without a way to see and break that claim, the price
 * of never losing uncommitted work is a table nobody else can edit.
 *
 * Collapsed by default and polling only while open: this is the one screen in
 * the app whose data is stale the instant it renders, so it refetches every
 * few seconds — which is fine for a panel somebody deliberately opened, and
 * would not be fine running behind every app-settings visit.
 */
export default function WhoIsWorkingPanel({
  workspaceId,
  appId,
}: {
  workspaceId: string;
  appId: string;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const activity = useQuery({
    queryKey: ["app-activity", workspaceId, appId],
    queryFn: () => api.appActivity(workspaceId, appId),
    enabled: open,
    // Claims live 30 seconds and are renewed every 20; a slower poll than
    // this would show fields as held that were released a moment ago, which
    // is exactly the confusion the panel exists to end.
    refetchInterval: open ? 5_000 : false,
  });
  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
    enabled: open,
    staleTime: 60_000,
  });
  // Field names come from the app's schema, which every other surface has
  // already fetched — the listing itself carries ids, since the lock store
  // has never heard of a field's name.
  const types = useQuery({
    queryKey: ["types", workspaceId, appId],
    queryFn: () => api.types(workspaceId, appId),
    enabled: open,
    staleTime: 60_000,
  });

  const release = useMutation({
    mutationFn: (lock: { typeId: string; entryId: string; fieldId: string }) =>
      api.forceReleaseFieldLock(workspaceId, appId, lock.typeId, lock.entryId, lock.fieldId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["app-activity", workspaceId, appId] }),
  });

  const memberOf = (userId: string) =>
    members.data?.find((candidate) => candidate.userId === userId);
  const nameOf = (userId: string) => {
    const member = memberOf(userId);
    return member?.name || member?.email || t("presence.someone");
  };
  const fieldName = (fieldId: string) =>
    types.data?.find((node) => node.id === fieldId)?.name ?? fieldId;

  const locks = activity.data?.locks ?? [];
  const viewers = activity.data?.viewers ?? [];

  /**
   * One row per (person, screen). A claim whose holder's heartbeat has not
   * landed yet — or has already lapsed, since claims outlive presence — still
   * gets a row, because a held field with nobody visibly behind it is the
   * single most useful thing this panel can show.
   */
  const places = new Map<
    string,
    { userId: string; typeId: string; typeName: string; entryId: string | null }
  >();
  for (const viewer of viewers) places.set(placeKey(viewer.userId, viewer), viewer);
  for (const lock of locks) {
    const key = placeKey(lock.holderId, lock);
    if (!places.has(key))
      places.set(key, {
        userId: lock.holderId,
        typeId: lock.typeId,
        typeName: lock.typeName,
        entryId: lock.entryId,
      });
  }
  const rows = [...places.values()].sort(
    (a, b) =>
      nameOf(a.userId).localeCompare(nameOf(b.userId)) || a.typeName.localeCompare(b.typeName),
  );

  return (
    <div className="rounded-lg border p-3" data-testid="who-is-working">
      <button
        className="font-medium text-gray-600"
        type="button"
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? "▾" : "▸"} {t("locks.title")}
      </button>
      {open && (
        <>
          <p className="mt-2 text-xs text-gray-500">{t("locks.hint")}</p>
          {rows.length === 0 ? (
            <p
              className="mt-2 text-xs text-gray-500 dark:text-gray-400"
              data-testid="who-is-working-empty"
            >
              {t("locks.none")}
            </p>
          ) : (
            <ul className="mt-2 divide-y rounded-lg border text-xs">
              {rows.map((row) => {
                const member = memberOf(row.userId);
                const held = locks.filter(
                  (lock) =>
                    lock.holderId === row.userId &&
                    lock.typeId === row.typeId &&
                    lock.entryId === row.entryId,
                );
                return (
                  <li key={placeKey(row.userId, row)} className="flex flex-col gap-1 px-3 py-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <Avatar
                        name={member?.name}
                        email={member?.email}
                        image={member?.image}
                        size={20}
                      />
                      <span className="font-medium">{nameOf(row.userId)}</span>
                      {row.entryId ? (
                        <Link
                          className="text-blue-600 hover:underline"
                          to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
                          params={{
                            workspaceId,
                            appId,
                            typeId: row.typeId,
                            entryId: row.entryId,
                          }}
                        >
                          {t("locks.onRecord", { table: row.typeName })}
                        </Link>
                      ) : (
                        <span className="text-gray-500">
                          {t("locks.onTable", { table: row.typeName })}
                        </span>
                      )}
                    </span>
                    {held.length > 0 && (
                      <span className="flex flex-wrap items-center gap-1.5">
                        {held.map((lock) => (
                          <span
                            key={lock.fieldId}
                            className="inline-flex items-center gap-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                            data-testid="held-field"
                          >
                            🔒 {fieldName(lock.fieldId)}
                            <span className="text-amber-700 dark:text-amber-400">
                              {t("locks.expiresIn", {
                                seconds: String(Math.round(lock.expiresInMs / 1000)),
                              })}
                            </span>
                            <button
                              type="button"
                              className="text-red-600 hover:underline disabled:opacity-50"
                              disabled={release.isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    t("locks.releaseConfirm", {
                                      field: fieldName(lock.fieldId),
                                      name: nameOf(lock.holderId),
                                    }),
                                  )
                                )
                                  release.mutate(lock);
                              }}
                            >
                              {t("locks.release")}
                            </button>
                          </span>
                        ))}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {release.isError && <p className="mt-2 text-red-600">{release.error.message}</p>}
        </>
      )}
    </div>
  );
}

const placeKey = (userId: string, place: { typeId: string; entryId: string | null }) =>
  `${userId}|${place.typeId}|${place.entryId ?? ""}`;
