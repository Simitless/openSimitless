import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { api } from "./api";
import { authClient } from "./auth-client";

/**
 * Field-level edit locks for one entry (legacy fieldLocker). Holds a live
 * `fieldId → holderId` map, refreshed by the realtime "locks" events (which the
 * invalidation hook maps to the ["locks"] query prefix) plus a TTL-safety poll.
 * `acquire`/`release` are called on focus/blur of each field. Member names are
 * resolved through the already-cached members query.
 */
export function useEntryFieldLocks(
  workspaceId: string,
  appId: string,
  entryId: string | null,
) {
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const myId = session.data?.user.id ?? null;

  const locksQuery = useQuery({
    queryKey: ["locks", workspaceId, appId, entryId],
    queryFn: () => api.entryFieldLocks(workspaceId, appId, entryId as string),
    enabled: Boolean(entryId),
    // TTL is 30s server-side; poll a little under that as a safety net beyond
    // the realtime push.
    refetchInterval: 25_000,
  });

  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["locks", workspaceId, appId, entryId] });

  const acquireMut = useMutation({
    mutationFn: (fieldId: string) => api.acquireFieldLock(workspaceId, appId, entryId as string, fieldId),
    onSettled: () => void invalidate(),
  });
  const releaseMut = useMutation({
    mutationFn: (fieldId: string) => api.releaseFieldLock(workspaceId, appId, entryId as string, fieldId),
    onSettled: () => void invalidate(),
  });

  const acquire = useCallback(
    (fieldId: string) => {
      if (entryId) acquireMut.mutate(fieldId);
    },
    [entryId, acquireMut],
  );
  const release = useCallback(
    (fieldId: string) => {
      if (entryId) releaseMut.mutate(fieldId);
    },
    [entryId, releaseMut],
  );

  const nameOf = useCallback(
    (userId: string): string => {
      const member = members.data?.find((candidate) => candidate.userId === userId);
      return member?.name || member?.email || "Someone else";
    },
    [members.data],
  );

  return {
    locks: locksQuery.data?.locks ?? {},
    myId,
    acquire,
    release,
    nameOf,
  };
}
