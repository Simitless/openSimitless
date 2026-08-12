import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "./api";
import { authClient } from "./auth-client";

/**
 * #12 P2 — the people on this screen with me.
 *
 * A heartbeat while the screen is open (the server's TTL is 45s, so 20s
 * leaves room for one lost request), an explicit leave on unmount, and the
 * realtime `presence` scope to hear about arrivals. The list is refetched on
 * a slow interval too: a viewer whose tab was closed without a leave expires
 * server-side, and nothing announces an expiry.
 *
 * Presence is not a lock. It refuses nothing — the value is knowing somebody
 * else is here before you start typing, which B44's chip only tells you once
 * they are already editing the same field.
 */
export function usePlacePresence(
  workspaceId: string,
  appId: string,
  typeId: string | null,
  entryId?: string | null,
) {
  const session = authClient.useSession();
  const myId = session.data?.user.id ?? null;
  const enabled = Boolean(workspaceId && appId && typeId);

  const viewers = useQuery({
    queryKey: ["presence", "place", workspaceId, appId, typeId, entryId ?? null],
    queryFn: () => api.placePresence(workspaceId, appId, typeId as string, entryId),
    enabled,
    // The catch-up for expiries, which are silent by nature.
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!enabled || !typeId) return;
    let stopped = false;
    const beat = () => {
      if (!stopped) void api.enterPlace(workspaceId, appId, typeId, entryId).catch(() => {});
    };
    beat();
    const timer = window.setInterval(beat, 20_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      // Leaving is best-effort: the TTL is the guarantee, this is the courtesy
      // that makes the avatar disappear promptly for everyone else.
      void api.leavePlace(workspaceId, appId, typeId, entryId).catch(() => {});
    };
  }, [enabled, workspaceId, appId, typeId, entryId]);

  /** Everyone here except me — I am not news to myself. */
  const others = (viewers.data?.viewers ?? []).filter((userId) => userId !== myId);
  return { others };
}
