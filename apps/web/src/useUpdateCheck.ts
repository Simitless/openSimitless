import { useEffect, useState } from "react";

/**
 * B26 — "update available" indicator (legacy tools/deployDate + forced
 * reload): poll the server build identity and flag when it changes under a
 * running tab. Hidden tabs reload themselves after a random stagger so a
 * deploy doesn't thundering-herd the server; visible tabs only show the
 * banner — never yank a form out from under someone.
 */

const CHECK_INTERVAL_MS = 5 * 60_000;
const MAX_STAGGER_MS = 5 * 60_000;

interface Health {
  version?: string | null;
  sha?: string | null;
}

function identity(health: Health): string {
  return `${health.version ?? ""}@${health.sha ?? ""}`;
}

export function useUpdateAvailable(): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let baseline: string | null = null;
    let cancelled = false;
    const check = async () => {
      try {
        const response = await fetch("/api/health");
        if (!response.ok) return;
        const current = identity((await response.json()) as Health);
        if (cancelled) return;
        if (baseline === null) baseline = current;
        else if (current !== baseline) setAvailable(true);
      } catch {
        // Offline or mid-deploy — try again next tick.
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!available || typeof document === "undefined") return;
    let timeout: number | null = null;
    const arm = () => {
      if (document.hidden && timeout === null)
        timeout = window.setTimeout(
          () => window.location.reload(),
          Math.random() * MAX_STAGGER_MS,
        );
      else if (!document.hidden && timeout !== null) {
        window.clearTimeout(timeout);
        timeout = null;
      }
    };
    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      document.removeEventListener("visibilitychange", arm);
      if (timeout !== null) window.clearTimeout(timeout);
    };
  }, [available]);

  return available;
}
