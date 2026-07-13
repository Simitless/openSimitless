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

export interface StartEnd {
  start: string;
  end: string;
}

export function asStartEnd(value: FieldValue): StartEnd | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.start === "string" && typeof candidate.end === "string"
    ? { start: candidate.start, end: candidate.end }
    : null;
}

/** Event span (legacy startend): {start, end} datetime pair, end >= start.
 * Recurrence rules (legacy recurrenceConfig) are deferred — see MIGRATION.md. */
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
    return span ? `${span.start} → ${span.end}` : "";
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
