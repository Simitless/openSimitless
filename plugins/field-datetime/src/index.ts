import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * Date/time values are stored as ISO-8601 strings:
 *  - date:     "YYYY-MM-DD"
 *  - datetime: "YYYY-MM-DDTHH:MM" (local, no timezone — legacy behavior)
 *  - time:     "HH:MM"
 */
const PATTERNS: Record<string, { re: RegExp; label: string }> = {
  date: { re: /^\d{4}-\d{2}-\d{2}$/, label: "YYYY-MM-DD" },
  datetime: { re: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, label: "YYYY-MM-DDTHH:MM" },
  time: { re: /^\d{2}:\d{2}(:\d{2})?$/, label: "HH:MM" },
};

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
function temporalKind(kind: string, name: string) {
  const pattern = PATTERNS[kind]!;
  return defineFieldType({
    kind,
    name,
    operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
    // B30 display options (legacy opts.countdown / opts.hideNow). `relative`
    // renders cells as "in 3 days" / "2 months ago"; `hideNow` removes the
    // one-click now-stamp button from the input. Display-only: neither
    // changes what the field stores, so `.catch` keeps writes flowing.
    config: z.object({
      relative: z.boolean().optional().catch(undefined),
      hideNow: z.boolean().optional().catch(undefined),
    }),
    value: z
      .string({ error: "expected a string" })
      .regex(pattern.re, { error: `expected ${pattern.label}` })
      .refine((value) => (kind === "time" ? isRealTime(value) : !Number.isNaN(Date.parse(value))), {
        error: kind === "time" ? "not a real time" : "not a real date",
      }),
    deserialize(raw) {
      if (raw == null) return null;
      const text = String(raw).trim();
      if (pattern.re.test(text)) return text;
      if (kind === "time") return null;
      const parsed = new Date(text);
      if (Number.isNaN(parsed.getTime())) return null;
      const iso = parsed.toISOString();
      return kind === "date" ? iso.slice(0, 10) : iso.slice(0, 16);
    },
    toText(value) {
      return value;
    },
  });
}

export const RECURRENCE_FREQS = ["daily", "weekly", "monthly", "yearly"] as const;
export type RecurrenceFreq = (typeof RECURRENCE_FREQS)[number];

const DATETIME_RE = PATTERNS.datetime!.re;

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
 * Expand a (possibly recurring) span into its occurrences overlapping
 * [rangeStart, rangeEnd] — used by calendar/agenda/gantt views. Non-recurring
 * spans yield themselves when overlapping. Capped at `max` occurrences.
 */
export function expandOccurrences(
  span: StartEnd,
  rangeStart: Date,
  rangeEnd: Date,
  max = 100,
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
  const until = rule.until ? new Date(`${rule.until}T23:59`) : null;
  const occurrences: { start: Date; end: Date }[] = [];
  const cursor = new Date(start);
  for (let count = 0; count < 1000 && occurrences.length < max; count++) {
    if (cursor > rangeEnd) break;
    if (until && cursor > until) break;
    const occurrenceEnd = new Date(cursor.getTime() + duration);
    if (occurrenceEnd >= rangeStart) {
      occurrences.push({ start: new Date(cursor), end: occurrenceEnd });
    }
    switch (rule.freq) {
      case "daily":
        cursor.setDate(cursor.getDate() + interval);
        break;
      case "weekly":
        cursor.setDate(cursor.getDate() + 7 * interval);
        break;
      case "monthly":
        cursor.setMonth(cursor.getMonth() + interval);
        break;
      case "yearly":
        cursor.setFullYear(cursor.getFullYear() + interval);
        break;
    }
  }
  return occurrences;
}

const startend = defineFieldType({
  kind: "startend",
  name: "Event (start/end)",
  operators: ["empty", "notEmpty"],
  config: z.object({}),
  value: spanSchema,
  validate(value) {
    for (const part of [value.start, value.end]) {
      if (!DATETIME_RE.test(part) || Number.isNaN(Date.parse(part)))
        return invalid("start/end must be datetimes (YYYY-MM-DDTHH:MM)");
    }
    if (value.end < value.start) return invalid("end must not be before start");
    if (value.recurrence !== undefined && value.recurrence !== null) {
      const parsed = recurrenceSchema.safeParse(value.recurrence);
      if (!parsed.success) return invalid(parsed.error.issues[0]?.message ?? "invalid recurrence");
    }
    return valid;
  },
  deserialize(raw) {
    // Accept "start/end" or "start,end" from CSV imports.
    const match = String(raw ?? "").split(/\s*[/,]\s*/);
    if (match.length !== 2) return null;
    const [start, end] = match as [string, string];
    if (Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) return null;
    return { start: start.slice(0, 16), end: end.slice(0, 16) };
  },
  toText(value) {
    const span = asStartEnd(value);
    if (!span) return "";
    const suffix = span.recurrence
      ? ` (every ${span.recurrence.interval ?? 1} ${span.recurrence.freq}${span.recurrence.until ? ` until ${span.recurrence.until}` : ""})`
      : "";
    return `${span.start} → ${span.end}${suffix}`;
  },
});

export default definePlugin({
  name: "@simitless/field-datetime",
  version: "0.1.0",
  fieldTypes: [
    temporalKind("date", "Date"),
    temporalKind("datetime", "Date & time"),
    temporalKind("time", "Time"),
    startend,
  ],
});
