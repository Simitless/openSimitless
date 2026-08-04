/**
 * Wall clock ↔ UTC instant, with no date library.
 *
 * A `datetime` is stored as a **UTC instant** (B35). Everything a person sees
 * or types is a **wall clock** reading — "2026-08-04T15:30" — which only means
 * something once you say *where*. These four functions are the whole boundary
 * between the two, and every datetime that crosses between storage and a human
 * goes through them.
 *
 * ## Why this is hand-written
 *
 * The platform ships no date library, and `Temporal` is not in Node 22. What
 * is available everywhere is the IANA database already inside `Intl`, which
 * can format an instant in any zone. That gives us the offset for an *instant*
 * directly; the other direction — a wall clock to the instant it names — is
 * the one that needs care, because it is genuinely ambiguous twice a year.
 *
 * ## The two hard days
 *
 * A wall time is not a function of an instant. On the two DST days a year:
 *
 * - **Spring forward** leaves a *gap*: 2026-03-29 02:30 never happens in
 *   Europe/Paris. We resolve forward, so it reads as 03:30 — the same thing
 *   `moment.tz` did, which is what legacy stored.
 * - **Fall back** leaves an *overlap*: 2026-10-25 02:30 happens twice in
 *   Europe/Paris, once at 00:30Z and again at 01:30Z. We take the **first**
 *   occurrence, matching moment and Luxon. Picking the later one is equally
 *   defensible and equally arbitrary; what matters is that it is decided here,
 *   once, instead of falling out of whichever way the arithmetic happened to
 *   round.
 *
 * Neither case can be made to go away — they are properties of the calendar,
 * not of this code. What this module guarantees is that they resolve the same
 * way every time, on the server and in the browser alike.
 */

/** `Intl.DateTimeFormat` is expensive to construct and we build one per zone. */
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(zone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(zone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    // `hourCycle` rather than `hour12: false` — the latter reports midnight as
    // hour 24 on some engines, which silently lands a day late.
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  formatterCache.set(zone, formatter);
  return formatter;
}

interface WallParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** What a clock in `zone` reads at `instant`. */
function partsInZone(instant: Date, zone: string): WallParts {
  const parts = formatterFor(zone).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((part) => part.type === type);
    return found ? Number(found.value) : 0;
  };
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/** True for an IANA zone this runtime knows. Anything else must not be stored. */
export function isValidZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The zone this runtime is in — the viewer's zone in a browser. */
export function localZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/**
 * `zone`'s offset from UTC at `instant`, in minutes, east positive
 * (Europe/Paris in August → 120).
 *
 * Read the instant's wall clock in the zone, then re-read those same digits as
 * if they were UTC: the gap between the two *is* the offset.
 */
export function zoneOffsetMinutes(instant: Date, zone: string): number {
  const parts = partsInZone(instant, zone);
  const asIfUTC = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  // `formatToParts` has no milliseconds, so compare against whole seconds or
  // every offset comes out a fraction of a minute off.
  const wholeSeconds = Math.floor(instant.getTime() / 1000) * 1000;
  return (asIfUTC - wholeSeconds) / 60000;
}

/** Two digits, for building the wall-clock strings back up. */
function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * The wall clock `zone` shows at `instant`, as "YYYY-MM-DDTHH:MM" — the exact
 * shape an `<input type="datetime-local">` reads and writes.
 */
export function instantToWall(instant: Date, zone: string): string {
  const parts = partsInZone(instant, zone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

const WALL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The instant at which `zone`'s clock reads `wall` ("YYYY-MM-DDTHH:MM").
 * Returns null if the string is not a wall clock at all.
 *
 * The offset we need depends on the instant, and the instant is what we are
 * solving for — so sample the zone a day either side of the naive guess, which
 * brackets any transition in between, and test both candidates the two offsets
 * produce. A candidate is real when the zone, at that instant, is actually at
 * the offset used to build it.
 *
 * - Both real (or one, unambiguous) → the earliest real one. On a fall-back
 *   day both are real and this is the first of the two 02:30s.
 * - Neither real → the wall time is in a spring-forward gap. Building from the
 *   *pre*-transition offset lands after the jump, which is the forward
 *   resolution described at the top.
 */
export function wallToInstant(wall: string, zone: string): Date | null {
  const match = WALL_RE.exec(wall);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const naive = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second ?? "0"),
  );
  if (Number.isNaN(naive)) return null;

  const offsetBefore = zoneOffsetMinutes(new Date(naive - DAY_MS), zone);
  const offsetAfter = zoneOffsetMinutes(new Date(naive + DAY_MS), zone);
  const real: number[] = [];
  for (const offset of offsetBefore === offsetAfter
    ? [offsetBefore]
    : [offsetBefore, offsetAfter]) {
    const candidate = naive - offset * 60000;
    if (zoneOffsetMinutes(new Date(candidate), zone) === offset) real.push(candidate);
  }
  if (real.length > 0) return new Date(Math.min(...real));
  return new Date(naive - offsetBefore * 60000);
}

/**
 * A stored `datetime`: always 24 characters, so a plain text `ORDER BY` over
 * the JSONB column still sorts chronologically. A variable-width format would
 * sort "2026-08-04T09:00Z" after "2026-08-04T10:00:00.000Z".
 */
export const INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The naive wall clock stored before B35, still readable everywhere. */
export const NAIVE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/**
 * Read a stored datetime, in either the current form or the one written
 * before B35. Lives here rather than in the field plugin because both halves
 * need it and they must not disagree: the server renders an export from the
 * stored string and the browser renders a cell from the same string, and a
 * row that reads as two different moments depending on which side is looking
 * is worse than either answer.
 *
 * A legacy naive value is read in `zone` — the same interpretation the
 * migration applies, so a row reads identically before and after it runs.
 */
export function parseStoredInstant(value: unknown, zone: string): Date | null {
  if (typeof value !== "string" || value === "") return null;
  if (INSTANT_PATTERN.test(value)) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (NAIVE_PATTERN.test(value)) return wallToInstant(value.slice(0, 16), zone);
  const loose = new Date(value);
  return Number.isNaN(loose.getTime()) ? null : loose;
}

/**
 * A short name for the zone at that instant — "CEST", "GMT+5:30" — for
 * labelling a reading whose zone is not the viewer's own.
 */
export function zoneAbbrev(instant: Date, zone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    timeZoneName: "short",
  }).formatToParts(instant);
  return parts.find((part) => part.type === "timeZoneName")?.value ?? zone;
}

/**
 * Whether two zone names mean the same clock right now — "Europe/Paris" and
 * "Europe/Brussels" do. Legacy left this as a `sameZones` TODO comparing
 * strings, so it warned people about a zone difference that wasn't one; the
 * warning is only worth showing when the readings would actually differ.
 */
export function sameClock(a: string, b: string, at: Date = new Date()): boolean {
  if (a === b) return true;
  if (!isValidZone(a) || !isValidZone(b)) return false;
  return zoneOffsetMinutes(at, a) === zoneOffsetMinutes(at, b);
}
