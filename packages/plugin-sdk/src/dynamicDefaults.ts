import { instantToWall } from "./zone.js";

/**
 * A default that is worked out when the record is made: "today" on a date,
 * "whoever is creating this" on a user field.
 *
 * Legacy had these — three buttons under a date field's default (yesterday,
 * today, tomorrow) and one under a user field's (current) — and stored the
 * word in the same `defVal` a fixed default lives in. The v1 importer has
 * carried `defVal` across since B36, so an imported app whose "Received"
 * field defaulted to today arrived with the *text* "today" as the default of
 * a date field, and every record created without that field was refused:
 * "today" is not a date. Nothing resolved the word.
 *
 * ## The word stays in `config.defaultValue`
 *
 * Not a second config key beside it. On the kinds that have dynamic defaults
 * the word cannot be mistaken for a fixed one — "today" is not a calendar
 * date and "current" is not a user id — so one key says what the default is,
 * and a field can never carry a fixed default and a dynamic one that
 * disagree. The cost is that this list is per kind, and a text field's
 * default of "today" is, correctly, the word.
 *
 * ## Resolved twice, on purpose
 *
 * - **In the browser, when a new record's form opens**, so the person sees
 *   the date they are about to save and can change it, and so "today" is
 *   their today. Somebody in Vancouver at eight in the evening is not on the
 *   server's calendar day.
 * - **On the server, for a create that left the field out** — an API client,
 *   a workflow, an inbound webhook. Nobody is looking, so the day is the
 *   workspace's (B107: its own zone, set when it was made), and UTC's only
 *   for a workspace that has none. A request that does say where it is
 *   gets its own day, as the form does.
 *
 * Both call `resolveDefault`, which is why it lives here and takes its clock
 * as an argument.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The dynamic defaults each kind offers, in the order an editor lists them. */
const DYNAMIC_DEFAULTS: Readonly<Record<string, readonly string[]>> = {
  date: ["today", "yesterday", "tomorrow"],
  // "now" rather than legacy's "today": on a field that holds a moment, today
  // is not an answer. The other two are that moment a day either way, as
  // legacy resolved them.
  datetime: ["now", "yesterday", "tomorrow"],
  // A period: half an hour, starting now (`period`, below). Spoken of as a
  // date & time is, because that is what its two ends are.
  startend: ["now", "yesterday", "tomorrow"],
  userselect: ["current"],
  userstags: ["current"],
};

export function dynamicDefaultsOf(kind: string): readonly string[] {
  return DYNAMIC_DEFAULTS[kind] ?? [];
}

export function isDynamicDefault(kind: string, value: unknown): value is string {
  return typeof value === "string" && dynamicDefaultsOf(kind).includes(value);
}

export interface DefaultContext {
  /** The moment the record is being made. */
  now: Date;
  /** Whose calendar "today" is read from. */
  zone: string;
  /** The signed-in person making the record, if there is one. */
  userId?: string | null;
}

/** `days` after the calendar date `zone` shows at `now`, as YYYY-MM-DD. */
export function calendarDate(now: Date, zone: string, days: number): string {
  const [year, month, day] = instantToWall(now, zone).slice(0, 10).split("-").map(Number);
  // Shifted as a date, not as 24 hours: across a clock change, a day later
  // by the clock is 23 or 25 hours later by the instant.
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days))
    .toISOString()
    .slice(0, 10);
}

/** To the minute: nobody means the seconds when they say "now". */
function moment(now: Date, days: number): string {
  const whole = Math.floor(now.getTime() / 60000) * 60000;
  return new Date(whole + days * DAY_MS).toISOString();
}

/**
 * Half an hour, starting on the quarter hour nearest `now`.
 *
 * Legacy's, to the letter (`defValueInit` of `startend` in its
 * systemfields.js): the minute of the hour rounded to the nearest fifteen,
 * seconds dropped, thirty minutes long. It was written onto a period field
 * there when it was made, so it is what most imported ones carry.
 *
 * The quarter hour is why this is not `moment` above: an appointment made at
 * 10:07 is at 10:00 or 10:15, and nobody wants to correct :07 by hand. It is
 * rounded on the minute rather than on the instant so that it matches legacy
 * at the half-way point (7 goes down, 8 goes up, whatever the seconds), and
 * on the UTC minute because every zone in use is a multiple of fifteen
 * minutes from it, so the quarter hours are the same ones everywhere.
 */
function period(now: Date, days: number): { start: string; end: string } {
  const minute = Math.floor(now.getTime() / 60000) * 60000;
  const past = new Date(minute).getUTCMinutes();
  const start = minute + (Math.round(past / 15) * 15 - past) * 60000 + days * DAY_MS;
  return {
    start: new Date(start).toISOString(),
    end: new Date(start + 30 * 60000).toISOString(),
  };
}

const OFFSET: Readonly<Record<string, number>> = { yesterday: -1, tomorrow: 1 };

/**
 * What a configured default comes to for a record made in `context`.
 *
 * A fixed default is returned as it is. A dynamic one becomes a value of the
 * field's own kind — or `undefined` when it has nothing to resolve to
 * ("current" on a public form, where nobody is signed in), which leaves the
 * field empty exactly as no default would.
 */
export function resolveDefault(kind: string, value: unknown, context: DefaultContext): unknown {
  if (!isDynamicDefault(kind, value)) return value;
  if (kind === "date") return calendarDate(context.now, context.zone, OFFSET[value] ?? 0);
  if (kind === "datetime") return moment(context.now, OFFSET[value] ?? 0);
  if (kind === "startend") return period(context.now, OFFSET[value] ?? 0);
  if (!context.userId) return undefined;
  return kind === "userstags" ? [context.userId] : context.userId;
}
