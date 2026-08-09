/**
 * A size a person can read, in the unit that suits it.
 *
 * Shared rather than written per screen, and it goes past MB on purpose: the
 * two places that showed sizes stopped there, which was fine for a backup
 * archive and stops being fine the moment a workspace's storage total is on
 * the screen. "40960.0 MB" is a number nobody converts in their head, and
 * multi-gigabyte assets are the reason direct upload exists.
 *
 * Binary units (1 KB = 1024 B) to match `MAX_UPLOAD_MB` and
 * `MAX_STORAGE_MB_PER_WORKSPACE`, which are both checked in MiB on the server.
 * A display that disagreed with the limit would have people reading 1000 MB
 * next to a cap of 1024.
 */
const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"] as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  // Whole bytes stay whole; everything else keeps one decimal, which is the
  // most precision that survives being read at a glance.
  return unit === 0 ? `${Math.round(value)} B` : `${value.toFixed(1)} ${UNITS[unit]}`;
}
