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
  typeId: string,
  entryId: string | null,
) {
  const queryClient = useQueryClient();
  const session = authClient.useSession();
  const myId = session.data?.user.id ?? null;

  const locksQuery = useQuery({
    queryKey: ["locks", workspaceId, appId, entryId],
    queryFn: () => api.entryFieldLocks(workspaceId, appId, typeId, entryId as string),
    enabled: Boolean(entryId),
    // TTL is 30s server-side; poll a little under that as a safety net beyond
    // the realtime push.
    refetchInterval: 25_000,
  });

  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
    // The caller passes `""` when there is no lock scope — a form for a record
    // that does not exist yet, which is the commonest way this component is
    // mounted. Without this the query fired `GET /api/workspaces//members` on
    // every new-entry form: a 401 or 403 nobody saw, because nothing renders a
    // members failure and the name it resolves is only ever a fallback.
    enabled: Boolean(workspaceId),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["locks", workspaceId, appId, entryId] });

  const acquireMut = useMutation({
    mutationFn: (fieldId: string) =>
      api.acquireFieldLock(workspaceId, appId, typeId, entryId as string, fieldId),
    onSettled: () => void invalidate(),
  });
  const releaseMut = useMutation({
    mutationFn: (fieldId: string) =>
      api.releaseFieldLock(workspaceId, appId, typeId, entryId as string, fieldId),
    onSettled: () => void invalidate(),
  });

  // Depend on the referentially-stable `.mutate` (not the mutation object,
  // which is a new identity every render) so `acquire`/`release` keep a stable
  // identity. An unstable identity here makes the consumer's renewal effect
  // re-run every render → acquire → invalidate → refetch → re-render → a
  // self-amplifying request storm broadcast to every connected client.
  const acquireFn = acquireMut.mutate;
  const releaseFn = releaseMut.mutate;
  const acquire = useCallback(
    (fieldId: string) => {
      if (entryId) acquireFn(fieldId);
    },
    [entryId, acquireFn],
  );
  const release = useCallback(
    (fieldId: string) => {
      if (entryId) releaseFn(fieldId);
    },
    [entryId, releaseFn],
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
