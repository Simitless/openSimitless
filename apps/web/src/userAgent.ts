/**
 * Tiny user-agent labeller for the sessions screen (B22). Best-effort and
 * deliberately coarse — "Firefox on Linux" beats a raw UA string, and a miss
 * just falls back to "Unknown device".
 */

const BROWSERS: [RegExp, string][] = [
  [/edg(e|a|ios)?\//i, "Edge"],
  [/opr\/|opera/i, "Opera"],
  [/firefox|fxios/i, "Firefox"],
  [/chrome|crios/i, "Chrome"],
  [/safari/i, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
  [/android/i, "Android"],
  [/iphone|ipad|ipod|ios/i, "iOS"],
  [/windows/i, "Windows"],
  [/mac os|macintosh/i, "macOS"],
  [/linux/i, "Linux"],
];

export function deviceLabel(userAgent: string | null | undefined): string {
  if (!userAgent) return "Unknown device";
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1];
  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? "Unknown device";
}
