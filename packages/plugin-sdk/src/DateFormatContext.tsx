import { createContext, type ReactNode, useCallback, useContext } from "react";
import { type DateFormatPreference, formatDate } from "./dateFormat.js";

/**
 * B34 — the reader's date format, available to every field `Cell` and view.
 *
 * A context rather than a prop, for the reason B35's zone is one: a date can
 * be rendered by a table cell, a detail panel, a kanban card, a calendar day
 * or a plugin nobody on this team wrote, and a format threaded through each
 * call site separately is a format that half of them will miss.
 *
 * The default is an empty preference, which `formatDate` treats as "whatever
 * the locale does" — so a host that never provides this renders exactly what
 * it rendered before the setting existed.
 */
const DateFormatContext = createContext<DateFormatPreference>({});

export function DateFormatProvider({
  preference,
  children,
}: {
  preference: DateFormatPreference;
  children: ReactNode;
}) {
  return <DateFormatContext.Provider value={preference}>{children}</DateFormatContext.Provider>;
}

/** The raw preference, for code that needs to inspect rather than format. */
export function useDateFormat(): DateFormatPreference {
  return useContext(DateFormatContext);
}

/**
 * A formatter bound to the reader's preference — the hook a `Cell` wants.
 *
 * The zone stays an explicit argument rather than being folded in here: it is
 * resolved per *field* (a pinned column overrides the reader), while the
 * format is per *reader* and never per field. Merging them would invite a call
 * site to pass one and forget the other.
 */
export function useFormatDate(): (
  instant: Date,
  options?: { withTime?: boolean; timeZone?: string },
) => string {
  const preference = useDateFormat();
  return useCallback(
    (instant: Date, options: { withTime?: boolean; timeZone?: string } = {}) =>
      formatDate(instant, preference, options),
    [preference],
  );
}
