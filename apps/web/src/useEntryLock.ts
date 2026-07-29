import { useEffect, useState } from "react";
import { api } from "./api";
import { authClient } from "./auth-client";

/**
 * Soft edit lock (legacy editlocks): acquire on mount, renew every 20s,
 * release on unmount. Advisory — the UI warns and disables save when
 * someone else holds the lock, the server does not hard-enforce it.
 */
export function useEntryLock(
  workspaceId: string,
  appId: string,
  typeId: string,
  entryId: string | null,
): { lockedByOther: boolean; holderId: string | null } {
  const [holderId, setHolderId] = useState<string | null>(null);
  const [mine, setMine] = useState(true);
  const session = authClient.useSession();
  const myId = session.data?.user.id;

  useEffect(() => {
    if (!entryId) return;
    let disposed = false;
    const attempt = () => {
      api
        .acquireLock(workspaceId, appId, typeId, entryId)
        .then((lock) => {
          if (disposed) return;
          setHolderId(lock.holderId);
          setMine(lock.acquired);
        })
        .catch(() => {});
    };
    attempt();
    const timer = window.setInterval(attempt, 20_000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      void api.releaseLock(workspaceId, appId, typeId, entryId).catch(() => {});
    };
  }, [workspaceId, appId, typeId, entryId]);

  return {
    lockedByOther: !mine && holderId !== null && holderId !== myId,
    holderId,
  };
}
