import {
  defineFieldType,
  definePlugin,
  INSTANT_PATTERN,
  instantToWall,
  invalid,
  isValidZone,
  NAIVE_PATTERN,
  parseStoredInstant,
  valid,
  wallToInstant,
  zoneOffsetMinutes,
} from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * Date/time values are stored as ISO-8601 strings:
 *  - date:     "YYYY-MM-DD"              — zone-less
 *  - datetime: "YYYY-MM-DDTHH:MM:SS.sssZ" — a UTC **instant** (B35)
 *  - time:     "HH:MM"                    — zone-less
 *
 * ## Why `datetime` is an instant and `date` is not (B35)
 *
 * A `datetime` names a moment two people in different countries must agree on:
 * a meeting, a deadline, a reading taken. Storing the wall clock someone typed
 * — which is what this port did, and what the naive "YYYY-MM-DDTHH:MM" above
 * used to be — shows everyone the *same digits*, which means everyone a
 * *different moment*. Legacy got this right: every write went
 * `moment.tz(wall, displayZone).toISOString()`.
 *
 * A `date` and a `time` are the opposite: a birthday is not an instant, and
 * shifting it by a zone is how you land a day early west of UTC. They stay
 * zone-less, and nothing here converts them.
 *
 * ## Reading is tolerant, writing is strict
 *
 * The value schema accepts a legacy naive datetime as well as an instant,
 * because `toText` and every other read path return empty for a value that
 * fails the schema — tightening it alone would blank every row written before
 * the migration rather than merely refusing the next write. `normalize`
 * converts naive to instant on the way in, and `validate` holds writes to the
 * instant form once it has.
 */
const PATTERNS: Record<string, { re: RegExp; label: string }> = {
  date: { re: /^\d{4}-\d{2}-\d{2}$/, label: "YYYY-MM-DD" },
  datetime: { re: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, label: "YYYY-MM-DDTHH:MM" },
  time: { re: /^\d{2}:\d{2}(:\d{2})?$/, label: "HH:MM" },
};

/**
 * The stored shapes come from the SDK, not from here: the browser reads the
 * same strings out of the same column, and a row that means two different
 * moments depending on which side is looking is worse than either answer.
 */
const INSTANT_RE = INSTANT_PATTERN;
const NAIVE_RE = NAIVE_PATTERN;

/**
 * The zone a *server-side* conversion uses when it has no viewer to ask: the
 * field's pinned zone if it has one, else UTC.
 *
 * UTC rather than the server's own zone is the point — `process.env.TZ` is a
 * deployment accident, and letting it decide would make the same payload mean
 * different instants on two machines running the same code.
 *
 * This is the zone *rendering* uses (`toText`). Reading a typed wall clock
 * uses {@link writerZone}.
 */
function serverZone(config: { zone?: string | undefined }): string {
  return config.zone && isValidZone(config.zone) ? config.zone : "UTC";
}

/**
 * The zone a typed wall clock was written in (B110's second rule, #391): the
 * field's pinned zone if it has one, else the zone the host resolved for the
 * write (the request's, else the workspace's), else UTC.
 *
 * It was the pin or UTC (B35). So `14:00` from an n8n flow, an AI agent or a
 * spreadsheet in Vancouver was stored as Greenwich's 14:00, seven hours early,
 * while a filter for the same string from the same client was read in its own
 * zone. A pin still wins: a column that means "Paris time" means it whoever
 * writes to it.
 */
function writerZone(
  config: { zone?: string | undefined },
  context: { zone?: string } | undefined,
): string {
  if (config.zone && isValidZone(config.zone)) return config.zone;
  return context?.zone && isValidZone(context.zone) ? context.zone : "UTC";
}

/** An ISO date & time with no zone, in the `T` form or with a space. */
const NAIVE_ANY = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:\.\d+)?)?$/;

/**
 * An ISO date and a 12-hour clock: what a day-first or month-first column
 * becomes once its order is applied to `1/3/26 2:00 PM` (#392).
 */
const TWELVE_HOUR = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])\.?m\.?$/i;

/** An ISO calendar date and nothing else. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Text that names its own zone: `Z`, an offset, or GMT/UTC. */
const NAMES_ZONE = /\d(?:\s*Z|\s*[+-]\d{2}:?\d{2})\s*$|\b(?:GMT|UTC)\b/i;

/**
 * A typed date & time as the instant it names, read in `zone` when it does not
 * name its own; null when it is not a date & time at all.
 *
 * The three shapes an import or an API client actually sends:
 *
 * - **ISO with no zone**, either form (`2026-08-04T14:00`, `2026-08-04 14:00`).
 *   The space form used to fall through to `new Date()`, which reads it in the
 *   server's `TZ` and ignored a pinned zone.
 * - **Something naming its zone** (`…Z`, `…+02:00`, `… GMT`): already a moment,
 *   and kept, whatever `zone` says.
 * - **Written out** (`Aug 4, 2026 2:00 PM`): the engine reads the words, and
 *   puts the result in the server's `TZ`. The wall clock it read is taken back
 *   out with local getters, which undo exactly that, and read in `zone`.
 *
 * A bare date is midnight of that day in `zone`.
 */
function readWallOrInstant(text: string, zone: string): Date | null {
  const iso = NAIVE_ANY.exec(text);
  if (iso) return wallToInstant(`${iso[1]}T${iso[2]}${iso[3] ? `:${iso[3]}` : ""}`, zone);
  const twelve = TWELVE_HOUR.exec(text);
  if (twelve) {
    const [, day, hour, minute, second, half] = twelve as unknown as string[];
    const h = Number(hour);
    if (h < 1 || h > 12) return null;
    // 12 AM is midnight and 12 PM is noon: the hour is taken modulo twelve,
    // and the afternoon adds twelve to that.
    const h24 = (h % 12) + (half!.toLowerCase() === "p" ? 12 : 0);
    const pad = (value: number) => String(value).padStart(2, "0");
    return wallToInstant(`${day}T${pad(h24)}:${minute}${second ? `:${second}` : ""}`, zone);
  }
  if (DAY_ONLY.test(text)) return wallToInstant(`${text}T00:00`, zone);
  const normalised = text
    .replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T")
    .replace(/ (?=[+-]\d{2}:?\d{2}$|Z$)/, "");
  const parsed = new Date(normalised);
  if (Number.isNaN(parsed.getTime())) return null;
  if (NAMES_ZONE.test(text)) return parsed;
  const pad = (part: number) => String(part).padStart(2, "0");
  const wall = `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(parsed.getSeconds())}`;
  return wallToInstant(wall, zone);
}

/** An instant string from anything already known to be a real date. */
function toInstant(value: Date): string {
  return value.toISOString();
}

/** A stored datetime as a UTC instant, whichever of the two forms it is in. */
const datetimeInstant = parseStoredInstant;

/** "+02:00" / "-05:30" / "Z" — the offset in force, so a rendering re-imports. */
function offsetLabel(instant: Date, zone: string): string {
  const minutes = zoneOffsetMinutes(instant, zone);
  if (minutes === 0) return "Z";
  const sign = minutes < 0 ? "-" : "+";
  const absolute = Math.abs(minutes);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

/**
 * How a datetime reads with nobody watching — an export, an email, a
 * document. The wall clock in the effective zone *plus* its offset, because a
 * bare wall clock in a CSV is the very ambiguity this milestone removes, and
 * because `deserialize` takes this back unchanged on re-import.
 *
 * To the minute, and to the second or the millisecond when the value has one
 * (#393). Written to the minute always, a moment stamped by a clock (an API
 * write, a workflow's `{{now}}`) came back from its own export without its
 * seconds. Every zone in use is a whole number of minutes from UTC, so the
 * seconds are the same everywhere and are read off the instant.
 */
function renderInstant(instant: Date, zone: string): string {
  const seconds = instant.getUTCSeconds();
  const millis = instant.getUTCMilliseconds();
  const pad = (part: number, width = 2) => String(part).padStart(width, "0");
  const precise =
    millis > 0 ? `:${pad(seconds)}.${pad(millis, 3)}` : seconds > 0 ? `:${pad(seconds)}` : "";
  return `${instantToWall(instant, zone).replace("T", " ")}${precise} ${offsetLabel(instant, zone)}`;
}

/** "25:99" matches the pattern and is not a time; the same for "2026-13-45". */
function isRealTime(value: string): boolean {
  const [hours, minutes, seconds] = value.split(":").map(Number);
  return (hours ?? 0) <= 23 && (minutes ?? 0) <= 59 && (seconds ?? 0) <= 59;
}

/**
 * The format is what these kinds store, so it goes in the schema — the same
 * call `field-email` and `field-url` make, and for the same reason: a value
 * that is not in the format is not a date, and there is no `normalize` here
 * whose job it would be to put it in one.
 */
/**
 * B30 display options (legacy opts.countdown / opts.hideNow). `relative`
 * renders cells as "in 3 days" / "2 months ago"; `hideNow` removes the
 * one-click now-stamp button from the input. Display-only: neither
 * changes what the field stores, so `.catch` keeps writes flowing.
 */
const displayConfig = {
  relative: z.boolean().optional().catch(undefined),
  hideNow: z.boolean().optional().catch(undefined),
};

/**
 * B35 zone options, on the kinds that store an instant.
 *
 * `zone` pins the field to one zone for everybody — "this column is always
 * Europe/Paris", which is what legacy users kept asking `hideTZ` to be and it
 * wasn't: hiding the switcher left the reading in the *viewer's* zone, so it
 * hid the control without fixing the disagreement. `hideTZ` keeps its legacy
 * meaning, hiding the per-view switcher.
 */
const zoneConfig = {
  zone: z
    .string()
    .refine(isValidZone, { error: "not a valid IANA time zone" })
    .optional()
    .catch(undefined),
  hideTZ: z.boolean().optional().catch(undefined),
};

/** `date` and `time`: zone-less by nature, and unchanged by B35. */
function zonelessKind(kind: "date" | "time", name: string) {
  const pattern = PATTERNS[kind]!;
  return defineFieldType({
    kind,
    name,
    operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
    config: z.object(displayConfig),
    value: z
      .string({ error: "expected a string" })
      .regex(pattern.re, { error: `expected ${pattern.label}` })
      .refine((value) => (kind === "time" ? isRealTime(value) : !Number.isNaN(Date.parse(value))), {
        error: kind === "time" ? "not a real time" : "not a real date",
      }),
    deserialize(raw, _config, context) {
      if (raw == null) return null;
      const text = String(raw).trim();
      if (pattern.re.test(text)) return text;
      if (kind === "time") return null;
      // `toISOString` would shift a date west of UTC onto the previous day —
      // the off-by-one legacy shipped. And the UTC getters this used instead
      // did the same thing east of it: `new Date("8/4/2026")` is the
      // server's local midnight, which in Kolkata is the 3rd in UTC (#391).
      //
      // So a date is read as a wall clock in the writer's zone and its day
      // taken there. Text with no zone keeps the day it names on any server;
      // a moment (`…T23:30:00-07:00`) is dated by the writer's calendar,
      // which is the only calendar the question has.
      const zone = context?.zone && isValidZone(context.zone) ? context.zone : "UTC";
      const instant = readWallOrInstant(text, zone);
      return instant ? instantToWall(instant, zone).slice(0, 10) : null;
    },
    toText(value) {
      return value;
    },
  });
}

/** `datetime`: a UTC instant. See the module docblock for why. */
const datetime = defineFieldType({
  kind: "datetime",
  name: "Date & time",
  operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
  config: z.object({ ...displayConfig, ...zoneConfig }),
  // Tolerant on purpose — an instant, or the naive wall clock written before
  // B35. Reads never lose a row; `validate` is what holds the line on writes.
  value: z
    .string({ error: "expected a string" })
    .refine((value) => INSTANT_RE.test(value) || NAIVE_RE.test(value), {
      error: "expected an ISO instant (YYYY-MM-DDTHH:MM:SS.sssZ)",
    })
    .refine((value) => !Number.isNaN(Date.parse(value)), { error: "not a real date" }),
  /**
   * The self-healing half: a naive datetime — from an API client written
   * against the old shape, or a stored default — becomes an instant here, read
   * in the field's pinned zone or UTC. Idempotent, as the hook requires: an
   * instant passes through untouched.
   */
  normalize(value, config, context) {
    if (INSTANT_RE.test(value)) return value;
    const instant = datetimeInstant(value, writerZone(config, context));
    return instant ? toInstant(instant) : value;
  },
  validate(value) {
    return INSTANT_RE.test(value)
      ? valid
      : invalid("datetime must be a UTC instant (YYYY-MM-DDTHH:MM:SS.sssZ)");
  },
  deserialize(raw, config, context) {
    if (raw == null) return null;
    const text = String(raw).trim();
    if (text === "") return null;
    if (INSTANT_RE.test(text)) return text;
    // A wall clock with no zone of its own is the writer's (#391); one that
    // carries an offset ("2026-08-04 14:00 +02:00", an RFC 3339 string)
    // already names an instant and keeps it. `readWallOrInstant` has the
    // three shapes.
    const instant = readWallOrInstant(text, writerZone(config, context));
    return instant ? toInstant(instant) : null;
  },
  toText(value, config, context) {
    // A value stored before B35 (a bare wall clock) is read as the migration
    // reads it, in the pin or UTC; what is written is on the pin, else the
    // workspace's clock (B110's first rule, #393), never the server's.
    const instant = datetimeInstant(value, serverZone(config));
    return instant ? renderInstant(instant, writerZone(config, context)) : "";
  },
});

export const RECURRENCE_FREQS = ["daily", "weekly", "monthly", "yearly"] as const;

/** The rule a period's `toText` writes after its two ends. */
const RULE_SUFFIX =
  /\s*\(every (\d+) (daily|weekly|monthly|yearly)(?: until (\d{4}-\d{2}-\d{2}))?\)$/;
export type RecurrenceFreq = (typeof RECURRENCE_FREQS)[number];

/** Recurrence rule (legacy recurrenceConfig): every `interval` freq until `until`. */
const recurrenceSchema = z.object({
  freq: z.enum(RECURRENCE_FREQS, {
    error: "recurrence.freq must be daily|weekly|monthly|yearly",
  }),
  interval: z
    .number({ error: "recurrence.interval must be a number >= 1" })
    .min(1, { error: "recurrence.interval must be a number >= 1" })
    .optional(),
  until: z
    .string({ error: "recurrence.until must be a date" })
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      error: "recurrence.until must be a date",
    })
    .optional(),
});

/**
 * Event span (legacy startend): {start, end} datetime pair, end >= start, plus
 * an optional recurrence rule (legacy recurrenceConfig).
 *
 * The schema carries the *shape* — two strings and whatever is in
 * `recurrence` — and every constraint on them stays a rule. `asStartEnd` is
 * the reader the calendar, agenda and gantt views work through, and it parses
 * against this schema: fold the datetime format in here and a span stored as
 * two plain dates disappears from the calendar rather than merely failing its
 * next write. Same for `recurrence` — a rule nobody recognises should read as
 * "no recurrence", which is what the hand-written walk did, and still be
 * reported on the way in, which it also did.
 *
 * A constraint belongs in the schema when a value violating it should read as
 * absent everywhere. For a scalar kind — `email`, `date`, `webcontent` — the
 * whole value is the constraint's subject, so the format goes in. For these
 * object kinds one bad part must not void the rest.
 */
const spanSchema = z.object(
  {
    // Not the whole sentence: `firstIssue` prefixes the path, so this reads
    // "start: must be a string" and names the offending half, where the
    // hand-written walk could only say the shape was wrong. "must be a …"
    // rather than "required" because the same check catches a key that is
    // present and mistyped.
    start: z.string({ error: "must be a string" }),
    end: z.string({ error: "must be a string" }),
    recurrence: z.unknown().optional(),
  },
  { error: "expected {start, end}" },
);

/**
 * What a *reader* can make sense of, which is looser than what a writer may
 * store: a rule with a frequency nobody recognises is no rule at all, but an
 * interval of 0 or an unparseable `until` still describe something a calendar
 * can draw. `validate` holds those to the stricter schema above on the way in.
 */
const readableRecurrence = z.object({
  freq: z.enum(RECURRENCE_FREQS),
  interval: z.number().optional().catch(undefined),
  until: z.string().optional().catch(undefined),
});

export type Recurrence = z.infer<typeof recurrenceSchema>;

export interface StartEnd {
  start: string;
  end: string;
  recurrence?: Recurrence;
}

/**
 * Read a span out of an unknown value, dropping a recurrence rule that does
 * not parse — one `safeParse` against each declaration rather than a
 * hand-written walk that could disagree with them.
 */
export function asStartEnd(value: unknown): StartEnd | null {
  const parsed = spanSchema.safeParse(value);
  if (!parsed.success) return null;
  const recurrence = readableRecurrence.safeParse(parsed.data.recurrence);
  return {
    start: parsed.data.start,
    end: parsed.data.end,
    ...(recurrence.success ? { recurrence: recurrence.data } : {}),
  };
}

/**
 * Advance a wall clock by one step of a recurrence rule.
 *
 * The arithmetic runs on a UTC `Date` used purely as a calendar — UTC has no
 * DST, so `setUTCDate` never lands on a day that repeats or a day that does
 * not exist, and the fields that come back out are the wall fields that went
 * in. Reading them with `instantToWall(…, "UTC")` is the inverse of putting
 * them in with `Date.UTC`.
 */
function stepWall(wall: string, freq: RecurrenceFreq, interval: number): string {
  const [datePart = "", timePart = ""] = wall.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const calendar = new Date(
    Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0),
  );
  switch (freq) {
    case "daily":
      calendar.setUTCDate(calendar.getUTCDate() + interval);
      break;
    case "weekly":
      calendar.setUTCDate(calendar.getUTCDate() + 7 * interval);
      break;
    case "monthly":
      calendar.setUTCMonth(calendar.getUTCMonth() + interval);
      break;
    case "yearly":
      calendar.setUTCFullYear(calendar.getUTCFullYear() + interval);
      break;
  }
  return instantToWall(calendar, "UTC");
}

/**
 * Expand a (possibly recurring) span into its occurrences overlapping
 * [rangeStart, rangeEnd] — used by calendar/agenda/gantt views. Non-recurring
 * spans yield themselves when overlapping. Capped at `max` occurrences.
 *
 * ## Why the stepping happens on the wall clock (B35)
 *
 * "Every day at 09:00" is a promise about a *clock*, not about a duration. Add
 * 24 hours to an instant and the meeting drifts to 08:00 or 10:00 the week the
 * clocks change — right through the fortnight it matters most. So each step
 * moves the wall reading in `zone` and converts back, which keeps every
 * occurrence at 09:00 and lets the interval between two of them be 23 or 25
 * hours where the calendar says it should be.
 */
export function expandOccurrences(
  span: StartEnd,
  rangeStart: Date,
  rangeEnd: Date,
  max = 100,
  zone = "UTC",
): { start: Date; end: Date }[] {
  const start = new Date(span.start);
  const end = new Date(span.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
  const duration = end.getTime() - start.getTime();
  const rule = span.recurrence;
  if (!rule) {
    return start <= rangeEnd && end >= rangeStart ? [{ start, end }] : [];
  }
  const interval = Math.max(1, Math.floor(rule.interval ?? 1));
  // The last day the rule covers, ending at that day's end *in `zone`* — an
  // "until" is a date someone picked off a calendar, not an instant.
  const until = rule.until ? wallToInstant(`${rule.until.slice(0, 10)}T23:59`, zone) : null;
  const occurrences: { start: Date; end: Date }[] = [];
  let wall = instantToWall(start, zone);
  for (let count = 0; count < 1000 && occurrences.length < max; count++) {
    const cursor = wallToInstant(wall, zone);
    if (!cursor || cursor > rangeEnd) break;
    if (until && cursor > until) break;
    const occurrenceEnd = new Date(cursor.getTime() + duration);
    if (occurrenceEnd >= rangeStart) {
      occurrences.push({ start: cursor, end: occurrenceEnd });
    }
    wall = stepWall(wall, rule.freq, interval);
  }
  return occurrences;
}

const startend = defineFieldType({
  kind: "startend",
  name: "Event (start/end)",
  // B35 P3: a span is filterable by date, answering "what is on / after /
  // before this day" by OVERLAP rather than by its start — the three-day
  // workshop is on Tuesday even though it began on Monday. The host reads one
  // level into the stored `{start, end}` to compare; see `filters.ts`.
  operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
  config: z.object(zoneConfig),
  value: spanSchema,
  /**
   * Both halves become instants, for the same reason a `datetime` does — a
   * span that starts at a wall clock starts at a different moment for each
   * person reading it. Idempotent: an instant is left alone.
   */
  normalize(value, config, context) {
    const zone = writerZone(config, context);
    const convert = (part: string): string => {
      if (INSTANT_RE.test(part)) return part;
      const instant = datetimeInstant(part, zone);
      return instant ? toInstant(instant) : part;
    };
    return { ...value, start: convert(value.start), end: convert(value.end) };
  },
  validate(value) {
    for (const part of [value.start, value.end]) {
      if (!INSTANT_RE.test(part) || Number.isNaN(Date.parse(part)))
        return invalid("start/end must be UTC instants (YYYY-MM-DDTHH:MM:SS.sssZ)");
    }
    // Both are fixed-width instants by now, so string order is time order.
    if (value.end < value.start) return invalid("end must not be before start");
    if (value.recurrence !== undefined && value.recurrence !== null) {
      const parsed = recurrenceSchema.safeParse(value.recurrence);
      if (!parsed.success) return invalid(parsed.error.issues[0]?.message ?? "invalid recurrence");
    }
    return valid;
  },
  /**
   * "start/end" or "start,end" from a CSV a person made, and
   * "start → end (every 2 monthly until 2026-12-31)", which is what `toText`
   * writes: it used to be unreadable here, so a period was dropped from an
   * export imported back, rule and all (#393).
   */
  deserialize(raw, config, context) {
    let text = String(raw ?? "").trim();
    let recurrence: Recurrence | undefined;
    const rule = RULE_SUFFIX.exec(text);
    if (rule) {
      const [, interval, freq, until] = rule as unknown as [
        string,
        string,
        RecurrenceFreq,
        string?,
      ];
      recurrence = {
        freq,
        ...(Number(interval) !== 1 ? { interval: Number(interval) } : {}),
        ...(until ? { until } : {}),
      };
      text = text.slice(0, rule.index).trim();
    }
    const match = text.includes("→") ? text.split("→") : text.split(/\s*[/,]\s*/);
    if (match.length !== 2) return null;
    const [start, end] = match as [string, string];
    const zone = writerZone(config, context);
    const from = readWallOrInstant(start.trim(), zone);
    const to = readWallOrInstant(end.trim(), zone);
    if (!from || !to) return null;
    return { start: toInstant(from), end: toInstant(to), ...(recurrence ? { recurrence } : {}) };
  },
  toText(value, config, context) {
    const span = asStartEnd(value);
    if (!span) return "";
    const stored = serverZone(config);
    const zone = writerZone(config, context);
    const part = (raw: string): string => {
      const instant = datetimeInstant(raw, stored);
      return instant ? renderInstant(instant, zone) : raw;
    };
    const suffix = span.recurrence
      ? ` (every ${span.recurrence.interval ?? 1} ${span.recurrence.freq}${span.recurrence.until ? ` until ${span.recurrence.until}` : ""})`
      : "";
    return `${part(span.start)} → ${part(span.end)}${suffix}`;
  },
});

export default definePlugin({
  name: "@simitless/field-datetime",
  version: "0.1.0",
  fieldTypes: [zonelessKind("date", "Date"), datetime, zonelessKind("time", "Time"), startend],
});
