/**
 * One instance at a time, for the jobs every instance arms.
 *
 * Each server process arms the same nightly crons (backups, retention,
 * dormancy, reaper, domain re-verification) and the same per-minute scanners.
 * Behind a load balancer that is N copies of each: N backup zips a night, N
 * reaper passes racing each other's deletes, and — the one that reaches a
 * person — N dormancy passes each sending the same "your account will be
 * deleted" email. Postgres is the one dependency every deployment already
 * has, so the lock lives there rather than in Redis, which is optional.
 *
 * Advisory locks rather than a lock table: they are held by a *connection*,
 * so a process that dies mid-run releases its lock with its socket instead of
 * leaving a row that says "running" until somebody deletes it by hand. That
 * is also why each lock gets a dedicated connection rather than one borrowed
 * from the control pool — a session lock taken on a pooled connection stays
 * with that connection when it goes back to the pool, can only be released
 * from it, and silently vanishes whenever the pool recycles it.
 */
import { createHash } from "node:crypto";
import postgres from "postgres";
import { env } from "../config";

/**
 * The two-key form, `pg_try_advisory_lock(int, int)`: this namespace first,
 * the job second. Two ints live in a different key space from the single
 * bigint the migration runner locks on (db/migrate.ts), so neither can ever
 * collide with the other whatever the numbers.
 */
export const JOB_LOCK_NAMESPACE = 0x5_1b_10c;

/**
 * One stable key per job. Append only: a renumbered job would, for the length
 * of a rolling deploy, be locked under two different keys by old and new
 * instances — which is to say not locked at all.
 */
export const JOB_LOCK_KEYS = {
  backups: 1,
  retention: 2,
  dormancy: 3,
  reaper: 4,
  domainRecheck: 5,
  workflowScheduler: 6,
  connectorScheduler: 7,
} as const;

export type JobName = keyof typeof JOB_LOCK_KEYS;

/**
 * How long a nightly job keeps its lock after it finishes, at least.
 *
 * Releasing the moment the work is done is not enough. Every instance's cron
 * fires at the same wall-clock minute, but not at the same millisecond — and
 * a pass with nothing to do (no dormant accounts, no custom domains) finishes
 * in milliseconds. The instance whose timer fired 200 ms late would then find
 * the lock free and run the whole thing again. Holding it for a few minutes
 * covers ordinary clock skew between hosts and costs one idle connection once
 * a night.
 */
export const NIGHTLY_MIN_HOLD_MS = 5 * 60_000;

type Connect = () => postgres.Sql;

/**
 * A connection that exists only to hold a lock. `max_lifetime: null` because
 * postgres.js otherwise recycles connections after 30-60 minutes, and a
 * recycled connection is a released lock nobody was told about.
 */
function lockConnection(): postgres.Sql {
  return postgres(env.CONTROL_DATABASE_URL, {
    max: 1,
    idle_timeout: 0,
    max_lifetime: null,
    onnotice: () => {},
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type Exclusive<T> = { ran: true; value: T } | { ran: false };

/**
 * Run `work` only if no other instance is running this job; otherwise skip.
 *
 * Skipping, not waiting: the other instance is doing exactly this work right
 * now, and doing it again afterwards is the bug. An error from `work` still
 * releases the lock (after the minimum hold) and is rethrown to the caller,
 * whose own logging already knows what the job was.
 */
export async function runExclusive<T>(
  job: JobName,
  work: () => Promise<T>,
  options: { minHoldMs?: number; connect?: Connect } = {},
): Promise<Exclusive<T>> {
  const { minHoldMs = NIGHTLY_MIN_HOLD_MS, connect = lockConnection } = options;
  return exclusively(JOB_LOCK_NAMESPACE, JOB_LOCK_KEYS[job], job, work, minHoldMs, connect);
}

/** A namespace of its own, so a connector's hash is never a job's number. */
const CONNECTOR_LOCK_NAMESPACE = 0x5_1b_10d;

/**
 * One sync of a connector at a time (B173). Two at once — the schedule and
 * somebody pressing the button — each find the same record missing on the
 * other side, and each add it. Two connectors whose ids hash alike wait for
 * one another, which costs a run and breaks nothing.
 */
export async function runConnectorExclusive<T>(
  connectorId: string,
  work: () => Promise<T>,
): Promise<Exclusive<T>> {
  const key = createHash("sha256").update(connectorId).digest().readInt32BE(0);
  return exclusively(CONNECTOR_LOCK_NAMESPACE, key, `connector ${connectorId}`, work, 0);
}

async function exclusively<T>(
  namespace: number,
  key: number,
  name: string,
  work: () => Promise<T>,
  minHoldMs: number,
  connect: Connect = lockConnection,
): Promise<Exclusive<T>> {
  const sql = connect();
  try {
    const [row] = await sql<{ acquired: boolean }[]>`
      SELECT pg_try_advisory_lock(${namespace}::int, ${key}::int) AS acquired
    `;
    if (!row?.acquired) {
      console.log(`[jobs] ${name}: another instance holds the lock — skipping this run`);
      return { ran: false };
    }
    // From acquisition, not from the call: connecting can take a second on a
    // loaded database, and that second must not come out of the hold.
    const acquiredAt = Date.now();
    try {
      return { ran: true, value: await work() };
    } finally {
      const remaining = minHoldMs - (Date.now() - acquiredAt);
      if (remaining > 0) await sleep(remaining);
      await sql`SELECT pg_advisory_unlock(${namespace}::int, ${key}::int)`.catch(() => {});
    }
  } finally {
    await sql.end({ timeout: 5 }).catch(() => {});
  }
}

/**
 * A lock one instance keeps for as long as it lives: leadership, for the
 * per-minute scanners.
 *
 * A nightly-style lock per scan would not do here. The workflow scanner
 * remembers per process when it last fired each workflow, and asks the
 * trigger "were you due since then?" — so two instances taking turns would
 * each see the other's minutes as missed and fire them again. One leader that
 * keeps scanning until it goes away keeps that memory in one place.
 *
 * `isLeader()` re-checks every call rather than trusting what it found last
 * time: if the connection dropped and postgres.js quietly reconnected, the new
 * backend does not hold the lock, and `pg_locks` is the only thing that knows.
 * The check comes before the try so a leader does not stack re-entrant
 * acquisitions (a session lock counts them) once a minute forever.
 */
export function leaderLock(job: JobName, connect: Connect = lockConnection) {
  const key = JOB_LOCK_KEYS[job];
  let sql: postgres.Sql | null = null;
  return {
    async isLeader(): Promise<boolean> {
      sql ??= connect();
      try {
        const [row] = await sql<{ leader: boolean }[]>`
          SELECT CASE
            WHEN EXISTS (
              SELECT 1 FROM pg_locks
              WHERE locktype = 'advisory' AND granted AND pid = pg_backend_pid()
                AND classid = ${JOB_LOCK_NAMESPACE}::int::oid
                AND objid = ${key}::int::oid AND objsubid = 2
            ) THEN true
            ELSE pg_try_advisory_lock(${JOB_LOCK_NAMESPACE}::int, ${key}::int)
          END AS leader
        `;
        return row?.leader === true;
      } catch (error) {
        // No database, no scan: the scan itself starts by reading the control
        // database, so claiming leadership blind would only move the error.
        console.error(`[jobs] ${job}: could not check the leader lock:`, (error as Error).message);
        return false;
      }
    },
    /** Close the connection, which is what releases the lock. */
    async release(): Promise<void> {
      const held = sql;
      sql = null;
      await held?.end({ timeout: 5 }).catch(() => {});
    },
  };
}
