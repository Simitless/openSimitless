import { useEffect, useState } from "react";

/**
 * PWA/offline shell (DECISIONS.md backlog #10): the app had no network-status
 * indicator at all before this — a request would just fail silently or with
 * a raw error. `navigator.onLine` is a coarse signal (true just means "some
 * network interface is up," not "the server is reachable"), which is exactly
 * why this is a banner, not a hard gate on the UI: real failures still show
 * their own errors, this only explains the common case honestly.
 */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  return online;
}
