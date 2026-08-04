/**
 * B34 — how a person wants dates written.
 *
 * ## What legacy asked for, and what it actually needs
 *
 * `userpreference.html` sketched six options and shipped none of them, the
 * whole control commented out: `dd/mm/yyyy`, `yyyy/mm/dd`, `mm/dd/yyyy` and
 * the same three space-separated. Read as string templates those are six
 * arbitrary permutations; read as *intent* they are two questions — **which
 * order** do the fields go in, and **how is the month written**.
 *
 * Porting the templates literally would have hard-coded Latin-script numerals
 * and Western separators into every date the app renders, which is wrong the
 * moment anyone reads it in a locale that does not use them. Porting the
 * intent means asking `Intl` for the parts and arranging those, so a Japanese
 * or Arabic reader still gets their own numerals, separators and month names
 * while the *order* is the one they asked for.
 *
 * The default is "auto", which is no formatting decision at all: whatever the
 * reader's own locale does. Most people should never touch this.
 */

/** Field order. "auto" defers to the locale, which is the default. */
export type DateOrder = "auto" | "dmy" | "mdy" | "ymd";

/** Whether the month is digits or a name. "auto" defers to the locale. */
export type DateMonthStyle = "auto" | "numeric" | "written";

export interface DateFormatPreference {
  order?: DateOrder;
  month?: DateMonthStyle;
}

/** The three parts a date is built from, whatever order they end up in. */
const ORDERS: Record<Exclude<DateOrder, "auto">, ("day" | "month" | "year")[]> = {
  dmy: ["day", "month", "year"],
  mdy: ["month", "day", "year"],
  ymd: ["year", "month", "day"],
};

/**
 * Whether this preference asks for anything at all. An all-auto preference
 * must take the plain `Intl` path — not an equivalent-looking reconstruction —
 * so that the overwhelming majority of readers, who never open this setting,
 * get exactly what the platform rendered before it existed.
 */
export function isDefaultDateFormat(preference: DateFormatPreference | undefined): boolean {
  if (!preference) return true;
  const order = preference.order ?? "auto";
  const month = preference.month ?? "auto";
  return order === "auto" && month === "auto";
}

/**
 * Reassemble a formatted date in the requested field order — when that can be
 * done without inventing anything.
 *
 * `Intl` decides order from the locale and offers no way to ask for a
 * different one, so the parts are formatted first and rearranged after. Every
 * character comes from the locale's own output; nothing here supplies a
 * separator or a digit.
 *
 * ## The two things it will not do
 *
 * **It will not rebuild a date that is already in the right order.** en-US
 * writes `Aug 04, 2026`, and a reader who asks for month-day-year is asking
 * for exactly that — so the locale's own string is kept, comma and all,
 * rather than reassembled into a poorer `Aug 04 2026`.
 *
 * **It will not rearrange field suffixes.** A locale's literals are not always
 * separators. Japanese with a written month formats as `2026年8月04日`, where
 * 年 means "year", 月 "month" and 日 "day" — they are **bound to the field
 * before them**, not punctuation between fields. Rearranging those produces
 * `04年8月2026日`: the day labelled as a year. The signature of that shape is a
 * literal *after the last field* combined with literals between fields that
 * disagree; where either is absent (en-US's `,` then space, Korean's uniform
 * `. ` before a trailing `.`) the punctuation is real and the reorder is safe.
 * Where both are present the locale keeps its own order and the reader still
 * gets the month style they asked for. Declining to act on a preference is a
 * poor outcome; rendering a date that says something false is a worse one.
 */
function reorder(
  parts: Intl.DateTimeFormatPart[],
  order: Exclude<DateOrder, "auto">,
): string | null {
  const fields = parts
    .map((part) => part.type)
    .filter((type): type is "day" | "month" | "year" =>
      ["day", "month", "year"].includes(type as string),
    );
  // A calendar that renders something other than these three (an era, a cyclic
  // year name) is not one this can safely take apart.
  if (fields.length !== 3) return null;
  if (fields.join() === ORDERS[order].join()) return null;

  const partValue = (type: "day" | "month" | "year"): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  // A literal that trails the last field belongs to it (Korean and Hungarian
  // both end on one) and rides along at the end rather than joining fields.
  const trailing = parts.at(-1)?.type === "literal" ? (parts.at(-1)?.value ?? "") : "";
  const between = parts
    .slice(0, trailing ? -1 : undefined)
    .filter((part) => part.type === "literal")
    .map((part) => part.value);
  const separator = between[0];
  if (!separator) return null;
  const uniform = between.every((literal) => literal === separator);
  if (trailing && !uniform) return null; // suffixes, not separators — see above
  return ORDERS[order].map(partValue).join(separator) + trailing;
}

/**
 * A date formatter honouring the reader's preference.
 *
 * `withTime` adds the time of day, which is never reordered — no locale writes
 * the clock before the date, and none of the six legacy options touched it.
 */
export function formatDate(
  instant: Date,
  preference: DateFormatPreference | undefined,
  options: { withTime?: boolean; timeZone?: string; locale?: string } = {},
): string {
  const { withTime = false, timeZone, locale } = options;
  const month = preference?.month ?? "auto";
  const order = preference?.order ?? "auto";

  // Nothing asked for: the plain path, byte-identical to what the platform
  // rendered before this preference existed.
  if (isDefaultDateFormat(preference)) {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      ...(withTime ? { timeStyle: "short" } : {}),
      ...(timeZone ? { timeZone } : {}),
    }).format(instant);
  }

  const dateOptions: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: month === "written" ? "short" : month === "numeric" ? "2-digit" : "short",
    day: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  };
  const formatter = new Intl.DateTimeFormat(locale, dateOptions);
  const rearranged = order === "auto" ? null : reorder(formatter.formatToParts(instant), order);
  // `null` means the locale's literals are field suffixes rather than
  // separators, so its own order is kept — see `reorder`.
  const datePart = rearranged ?? formatter.format(instant);
  if (!withTime) return datePart;

  const timePart = new Intl.DateTimeFormat(locale, {
    timeStyle: "short",
    ...(timeZone ? { timeZone } : {}),
  }).format(instant);
  return `${datePart} ${timePart}`;
}
