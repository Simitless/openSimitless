/**
 * The activation funnel — of the people who signed up, how many built
 * something, and how many came back.
 *
 * `/admin/stats` answers with *levels*: users, workspaces, apps, records, and a
 * daily snapshot of each. A level is the wrong shape for the question the
 * launch month asks, and no amount of history fixes that: a thousand records
 * says nothing about whether one person made a thousand or a hundred people
 * made ten, and "users: 40" says nothing about how many of the forty got past
 * the empty state.
 *
 * So this is per account, and it is five first-times. Deliberately five, and
 * deliberately these: each is a moment where somebody could have stopped and
 * did not.
 *
 * **It reads what the platform already records.** `user_actions` has carried
 * `app.created`, `app.imported` and `entry.created` since the audit log was
 * widened to creation events; `invitations` carries who invited whom and when;
 * `sessions` carries a row per sign-in. Nothing here is a new event stream, and
 * that is the point — a funnel built on new instrumentation cannot answer
 * anything about the people who arrived before it shipped.
 */

/** One account's raw first-times, as the control plane can answer them. */
export interface ActivationInput {
  userId: string;
  email: string;
  signedUpAt: Date;
  /** First app built from scratch (`app.created`). */
  firstAppAt: Date | null;
  /** First app instantiated from a template or an import (`app.imported`). */
  firstTemplateAppAt: Date | null;
  firstRecordAt: Date | null;
  firstInviteAt: Date | null;
  /** Distinct UTC days this account signed in on, in any order. */
  signInDays: string[];
}

/** The five steps, in the order somebody meets them. */
export const ACTIVATION_STEPS = ["app", "record", "invite", "returned"] as const;
export type ActivationStep = (typeof ACTIVATION_STEPS)[number];

export interface ActivationRow {
  userId: string;
  email: string;
  signedUpAt: string;
  /** When each step first happened, or null. `returned` carries the day. */
  reached: Record<ActivationStep, string | null>;
  /** How the first app arrived — the product question the split exists for. */
  firstAppFrom: "template" | "scratch" | null;
}

export interface ActivationFunnel {
  signedUp: number;
  reached: Record<ActivationStep, number>;
  /** Median hours from sign-up to each step, over the accounts that reached it. */
  medianHoursTo: Record<ActivationStep, number | null>;
  /** Of the accounts with an app, how many started from a template. */
  firstAppFromTemplate: number;
  firstAppFromScratch: number;
}

const day = (at: Date): string => at.toISOString().slice(0, 10);

/**
 * The earlier of two moments, either of which may be absent.
 *
 * A first app is whichever of "built one" and "started from a template"
 * happened first, not whichever the query listed first.
 */
function earliest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a.getTime() <= b.getTime() ? a : b;
}

/**
 * Did they come back?
 *
 * A sign-in on a **calendar day other than the day they signed up**. Same-day
 * sessions are not a return — a person who signs up, closes the tab and opens
 * it again after lunch has not told us anything, and counting them would make
 * the one honest retention number in this file dishonest on its first day.
 *
 * Days are UTC. A launch cohort is spread across zones and their own
 * boundaries are not reliably known, so a uniform arbitrary boundary beats a
 * per-person one that is right for some and guessed for the rest.
 *
 * Returns the first such day, so the timeline can show when rather than
 * whether.
 */
export function returnedOn(signedUpAt: Date, signInDays: string[]): string | null {
  const signupDay = day(signedUpAt);
  const later = signInDays.filter((candidate) => candidate > signupDay).sort();
  return later[0] ?? null;
}

/** One account's timeline. */
export function activationRow(input: ActivationInput): ActivationRow {
  const firstApp = earliest(input.firstAppAt, input.firstTemplateAppAt);
  const returned = returnedOn(input.signedUpAt, input.signInDays);
  return {
    userId: input.userId,
    email: input.email,
    signedUpAt: input.signedUpAt.toISOString(),
    reached: {
      app: firstApp?.toISOString() ?? null,
      record: input.firstRecordAt?.toISOString() ?? null,
      invite: input.firstInviteAt?.toISOString() ?? null,
      returned,
    },
    firstAppFrom: !firstApp ? null : firstApp === input.firstTemplateAppAt ? "template" : "scratch",
  };
}

/** The middle value, or the mean of the two middles. Empty is null. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

/**
 * The funnel over a cohort.
 *
 * **Median, not mean.** One person who signs up, forgets, and comes back three
 * weeks later moves a mean enough to hide what everybody else did — and with a
 * cohort of ten, which is what the launch month plans for, it moves it a long
 * way. The median says what a typical account did, which is the question.
 *
 * `returned` is measured to the *day* rather than the moment, because that is
 * all the step means; the hours are computed from the start of that day, so a
 * return is never reported as faster than a day.
 */
export function activationFunnel(rows: ActivationRow[]): ActivationFunnel {
  const reached: Record<ActivationStep, number> = { app: 0, record: 0, invite: 0, returned: 0 };
  const hours: Record<ActivationStep, number[]> = { app: [], record: [], invite: [], returned: [] };

  for (const row of rows) {
    const signedUp = new Date(row.signedUpAt).getTime();
    for (const step of ACTIVATION_STEPS) {
      const at = row.reached[step];
      if (!at) continue;
      reached[step] += 1;
      const moment = step === "returned" ? new Date(`${at}T00:00:00.000Z`) : new Date(at);
      hours[step].push((moment.getTime() - signedUp) / 3_600_000);
    }
  }

  return {
    signedUp: rows.length,
    reached,
    medianHoursTo: {
      app: median(hours.app),
      record: median(hours.record),
      invite: median(hours.invite),
      returned: median(hours.returned),
    },
    firstAppFromTemplate: rows.filter((row) => row.firstAppFrom === "template").length,
    firstAppFromScratch: rows.filter((row) => row.firstAppFrom === "scratch").length,
  };
}
