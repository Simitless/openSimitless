import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { invalidateSoon } from "./invalidateSoon";

/**
 * Subscribe to the server's invalidation stream and invalidate the matching
 * query prefixes. Reconnects with a small backoff; the server authenticates
 * the socket via the session cookie at upgrade.
 */
export function useRealtimeInvalidation() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let disposed = false;

    /**
     * Has this hook held a live socket before? Only a RE-connection needs the
     * catch-up below; the first one arrives beside queries that have just
     * loaded, and invalidating those would double every fetch on page load.
     */
    let connectedBefore = false;

    const connect = () => {
      const protocol = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${location.host}/ws`);
      /**
       * Whatever changed while the socket was down was announced to nobody.
       *
       * Without this, a blip — a sleeping laptop, a proxy dropping the
       * connection, a rolling deploy — leaves every open screen stale until
       * its own poll comes round, which is up to 25 seconds of a record that
       * has already changed, or a lock chip that never appears. The socket
       * coming back IS the signal that something may have been missed, so
       * the honest response is to re-ask rather than to wait out a timer.
       *
       * It is a blunt refetch on purpose: the events that were lost cannot
       * be known, so narrowing it would mean guessing which scopes to
       * refresh and being wrong in exactly the cases this exists for.
       */
      socket.onopen = () => {
        if (connectedBefore) void queryClient.invalidateQueries();
        connectedBefore = true;
      };
      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data as string) as { scope?: string };
          // Gathered, not acted on one by one: a single save is announced
          // several times over (invalidateSoon.ts).
          if (event.scope) invalidateSoon(queryClient, [event.scope]);
        } catch {
          /* ignore malformed frames */
        }
      };
      socket.onclose = () => {
        if (!disposed) timer = window.setTimeout(connect, 3000);
      };
    };
    connect();

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      socket?.close();
    };
  }, [queryClient]);
}
