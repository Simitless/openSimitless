import { relativeDay, relativeDayOffset } from "./relativeDay.js";

type Mode = "date" | "today" | "ago" | "ahead" | "typed";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function modeOf(value: unknown): Mode {
  const offset = relativeDayOffset(value);
  if (offset !== null) return offset === 0 ? "today" : offset < 0 ? "ago" : "ahead";
  if (value === undefined || value === null || value === "") return "date";
  return typeof value === "string" && DAY.test(value) ? "date" : "typed";
}

/**
 * B161 — the operand of a filter on a date: a day off the calendar, or one
 * counted from today.
 *
 * Here rather than in the app because two editors need it: the filter builder
 * in the web app, and the filters of a dashboard widget, which is a plugin.
 *
 * A saved filter may hold something this control does not offer, such as a
 * date with a time from an API client. That is shown as text and kept until
 * somebody changes it: a date input would show it as blank, which reads as "no
 * value" over a filter that has one.
 */
export default function DayOperandInput({
  value,
  onChange,
  className = "",
}: {
  value: unknown;
  onChange: (value: string) => void;
  className?: string;
}) {
  const mode = modeOf(value);
  const distance = Math.abs(relativeDayOffset(value) ?? 0);
  return (
    <span className="inline-flex items-center gap-1">
      {(mode === "ago" || mode === "ahead") && (
        <input
          type="number"
          min={1}
          max={99999}
          aria-label="Number of days"
          className={`w-16 ${className}`}
          value={distance}
          onChange={(event) => {
            // Zero is "today", which has its own entry in the list: cleared or
            // zeroed, the box holds at one rather than vanish mid-edit.
            const days = Math.min(99999, Math.max(1, Math.trunc(Number(event.target.value)) || 1));
            onChange(relativeDay(mode === "ago" ? -days : days));
          }}
        />
      )}
      <select
        aria-label="Which day"
        className={className}
        value={mode}
        onChange={(event) => {
          const next = event.target.value as Mode;
          if (next === "today") onChange("today");
          else if (next === "ago") onChange(relativeDay(-(distance || 7)));
          else if (next === "ahead") onChange(relativeDay(distance || 7));
          else if (next === "date") onChange("");
        }}
      >
        <option value="date">on date…</option>
        <option value="today">today</option>
        <option value="ago">days ago</option>
        <option value="ahead">days from now</option>
        {mode === "typed" && <option value="typed">as typed</option>}
      </select>
      {(mode === "date" || mode === "typed") && (
        <input
          type={mode === "date" ? "date" : "text"}
          aria-label="Date"
          className={className}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </span>
  );
}
