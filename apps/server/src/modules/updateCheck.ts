import { Cron } from "croner";
import { z } from "zod";
import { env } from "../config";
import { SERVER_VERSION } from "./version";

/**
 * B151 — is there a newer release than the one running here?
 *
 * Off unless the operator turns it on (`UPDATE_CHECK`), because it is the one
 * request this platform would make to us rather than to a host the operator
 * named. Everything that decides what is sent and what the answer means is a
 * pure function below; the scheduler at the bottom is the only part that
 * touches the network, and it does nothing at all when the setting is off.
 */

/** A release version: `0.2.0`, or `v0.2.0` as a tag spells it. */
const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

/**
 * Compare two versions; `null` when either is not one (a `dev` build, or an
 * answer that is not a version). Pre-releases sort before their release, as
 * semver says, and are otherwise compared as text — enough for `-rc.1` and
 * `-rc.2`, which is all this project would publish.
 */
export function compareVersions(a: string, b: string): number | null {
  const left = SEMVER.exec(a.trim());
  const right = SEMVER.exec(b.trim());
  if (!left || !right) return null;
  for (let part = 1; part <= 3; part++) {
    const difference = Number(left[part]) - Number(right[part]);
    if (difference !== 0) return Math.sign(difference);
  }
  const [leftPre, rightPre] = [left[4], right[4]];
  if (leftPre === rightPre) return 0;
  if (!leftPre) return 1;
  if (!rightPre) return -1;
  return leftPre < rightPre ? -1 : 1;
}

/**
 * The request's headers: the running version, in the user agent, and nothing
 * else — no instance id, no host name, no counts, no cookie (B151, "What is
 * sent"). A pure function so the test can pin the whole of what leaves this
 * server. The version rides in the user agent rather than a query string so
 * the URL stays a plain file that any static host, or a fork's mirror, can
 * serve.
 */
export function updateCheckHeaders(version: string): Record<string, string> {
  return { accept: "application/json", "user-agent": `Simitless/${version}` };
}

/** `latest.json`. Anything else is ignored, not trusted. */
const answerSchema = z.object({
  version: z.string().regex(SEMVER),
  date: z.string().optional(),
  /** Whether this release fixes a security issue. */
  security: z.boolean().optional(),
  /**
   * The newest release that fixed one, so an instance two releases behind
   * learns that it is missing a security fix even when the latest release
   * is not itself one.
   */
  lastSecurity: z.string().regex(SEMVER).optional(),
  /** The release's notes; shown as a link, so only http(s) is accepted. */
  notes: z
    .string()
    .url()
    .refine((value) => /^https?:\/\//.test(value))
    .optional(),
});

export type UpdateState =
  | { status: "off" }
  /** On, and not asked yet — the first check runs a minute after boot. */
  | { status: "pending" }
  | { status: "current"; latest: string; checkedAt: string }
  | {
      status: "behind";
      latest: string;
      date: string | null;
      /** A release newer than this one fixed a security issue. */
      security: boolean;
      notes: string | null;
      checkedAt: string;
    }
  /** The endpoint could not be reached, or answered nonsense. */
  | { status: "failed"; error: string; checkedAt: string };

const bare = (version: string) => version.trim().replace(/^v/, "");

/**
 * Read the endpoint's answer against the running version. A `dev` build
 * cannot be behind anything, so it reads as current: telling somebody running
 * `pnpm dev` to upgrade would be noise.
 */
export function updateVerdict(running: string, body: unknown, checkedAt: string): UpdateState {
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) return { status: "failed", error: "unexpected answer", checkedAt };
  const { version, date, security, lastSecurity, notes } = parsed.data;
  const order = compareVersions(running, version);
  if (order === null || order >= 0) return { status: "current", latest: bare(version), checkedAt };
  const missingFix = lastSecurity ? (compareVersions(running, lastSecurity) ?? 0) < 0 : false;
  return {
    status: "behind",
    latest: bare(version),
    date: date ?? null,
    security: security === true || missingFix,
    notes: notes ?? null,
    checkedAt,
  };
}

export interface UpdateCheckSettings {
  enabled: boolean;
  endpoint: string;
  version: string;
}

const fromEnv = (): UpdateCheckSettings => ({
  enabled: env.UPDATE_CHECK,
  endpoint: env.UPDATE_CHECK_URL,
  version: SERVER_VERSION,
});

let state: UpdateState = { status: "off" };

/** What /admin shows. */
export function updateState(): UpdateState {
  return state;
}

/**
 * Ask once. Refuses to send anything when the setting is off, so a caller
 * that forgot to check cannot make it phone home: the promise is kept here,
 * not by whoever calls.
 */
export async function runUpdateCheck(
  settings: UpdateCheckSettings = fromEnv(),
  fetchImpl: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<UpdateState> {
  if (!settings.enabled) {
    state = { status: "off" };
    return state;
  }
  const checkedAt = now().toISOString();
  try {
    const response = await fetchImpl(settings.endpoint, {
      headers: updateCheckHeaders(settings.version),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    state = response.ok
      ? updateVerdict(settings.version, await response.json(), checkedAt)
      : { status: "failed", error: `HTTP ${response.status}`, checkedAt };
  } catch (error) {
    state = {
      status: "failed",
      error: error instanceof Error ? error.message : String(error),
      checkedAt,
    };
  }
  return state;
}

let job: Cron | null = null;
let first: ReturnType<typeof setTimeout> | null = null;

/**
 * Daily, at a minute picked at boot, so a thousand instances do not all ask
 * at 02:00 sharp; and once a minute after boot, so an operator who has just
 * turned it on sees an answer today. Every instance of a deployment asks for
 * itself rather than taking a lock: each keeps its answer in memory, and the
 * endpoint's count is of addresses, so a deployment behind one address is one
 * instance either way.
 */
export function startUpdateCheck(
  settings: UpdateCheckSettings = fromEnv(),
  fetchImpl: typeof fetch = fetch,
): void {
  if (!settings.enabled) {
    state = { status: "off" };
    return;
  }
  if (job) return;
  state = { status: "pending" };
  const minute = Math.floor(Math.random() * 60);
  const hour = Math.floor(Math.random() * 24);
  job = new Cron(`${minute} ${hour} * * *`, () => void runUpdateCheck(settings, fetchImpl));
  first = setTimeout(() => void runUpdateCheck(settings, fetchImpl), 60_000);
  first.unref?.();
}

export function stopUpdateCheck(): void {
  job?.stop();
  job = null;
  if (first) clearTimeout(first);
  first = null;
}
