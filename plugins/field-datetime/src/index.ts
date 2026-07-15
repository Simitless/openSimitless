import {
  definePlugin,
  invalid,
  valid,
  type FieldTypePlugin,
  type FieldValue,
  type ValidationResult,
} from "@simitless/plugin-sdk";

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

function validateTemporal(kind: string, value: FieldValue): ValidationResult {
  if (typeof value !== "string") return invalid("expected a string");
  const pattern = PATTERNS[kind];
  if (!pattern) return invalid(`unknown temporal kind ${kind}`);
  if (!pattern.re.test(value)) return invalid(`expected ${pattern.label}`);
  if (kind === "time") {
    const [hours, minutes, seconds] = value.split(":").map(Number);
    if ((hours ?? 0) > 23 || (minutes ?? 0) > 59 || (seconds ?? 0) > 59)
      return invalid("not a real time");
    return valid;
  }
  if (Number.isNaN(Date.parse(value))) return invalid("not a real date");
  return valid;
}

function temporalKind(kind: string, name: string): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
    validate: (value) => validateTemporal(kind, value),
    deserialize(raw) {
      if (raw == null) return null;
      const text = String(raw).trim();
      if (PATTERNS[kind]?.re.test(text)) return text;
      if (kind === "time") return null;
      const parsed = new Date(text);
      if (Number.isNaN(parsed.getTime())) return null;
      const iso = parsed.toISOString();
      return kind === "date" ? iso.slice(0, 10) : iso.slice(0, 16);
    },
    toText(value) {
      return typeof value === "string" ? value : "";
    },
  };
}

export const RECURRENCE_FREQS = ["daily", "weekly", "monthly", "yearly"] as const;
export type RecurrenceFreq = (typeof RECURRENCE_FREQS)[number];

/** Recurrence rule (legacy recurrenceConfig): every `interval` freq until `until`. */
export interface Recurrence {
  freq: RecurrenceFreq;
  interval?: number;
  until?: string;
}

export interface StartEnd {
  start: string;
  end: string;
  recurrence?: Recurrence;
}

export function asStartEnd(value: FieldValue): StartEnd | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.start !== "string" || typeof candidate.end !== "string") return null;
  const span: StartEnd = { start: candidate.start, end: candidate.end };
  const recurrence = candidate.recurrence as Record<string, unknown> | undefined;
  if (
    recurrence &&
    typeof recurrence === "object" &&
    RECURRENCE_FREQS.includes(recurrence.freq as RecurrenceFreq)
  ) {
    span.recurrence = {
      freq: recurrence.freq as RecurrenceFreq,
      ...(typeof recurrence.interval === "number" ? { interval: recurrence.interval } : {}),
      ...(typeof recurrence.until === "string" ? { until: recurrence.until } : {}),
    };
  }
  return span;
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

/** Event span (legacy startend): {start, end} datetime pair, end >= start,
 * plus an optional recurrence rule (legacy recurrenceConfig). */
const startend: FieldTypePlugin = {
  kind: "startend",
  name: "Event (start/end)",
  operators: ["empty", "notEmpty"],
  validate(value: FieldValue) {
    const span = asStartEnd(value);
    if (!span) return invalid("expected {start, end}");
    for (const part of [span.start, span.end]) {
      if (!PATTERNS.datetime!.re.test(part) || Number.isNaN(Date.parse(part)))
        return invalid("start/end must be datetimes (YYYY-MM-DDTHH:MM)");
    }
    if (span.end < span.start) return invalid("end must not be before start");
    const raw = (value as Record<string, unknown>).recurrence;
    if (raw !== undefined && raw !== null) {
      const recurrence = raw as Record<string, unknown>;
      if (!RECURRENCE_FREQS.includes(recurrence.freq as RecurrenceFreq))
        return invalid("recurrence.freq must be daily|weekly|monthly|yearly");
      if (
        recurrence.interval !== undefined &&
        (typeof recurrence.interval !== "number" || recurrence.interval < 1)
      )
        return invalid("recurrence.interval must be a number >= 1");
      if (
        recurrence.until !== undefined &&
        (typeof recurrence.until !== "string" || Number.isNaN(Date.parse(recurrence.until)))
      )
        return invalid("recurrence.until must be a date");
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
};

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
