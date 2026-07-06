import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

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

    const connect = () => {
      const protocol = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${location.host}/ws`);
      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data as string) as { scope?: string };
          if (event.scope) void queryClient.invalidateQueries({ queryKey: [event.scope] });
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
