import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { JOB_LOCK_KEYS, JOB_LOCK_NAMESPACE, leaderLock, runExclusive } from "./jobLock";

/**
 * The cross-instance lock, against a real Postgres — the property under test
 * is what Postgres does with two connections, and a mock would only restate
 * the implementation.
 *
 * Deliberately the *data* database, not the control one the server locks on.
 * Advisory locks are per database, so a dev server left running on the same
 * cluster cannot hold one of these keys and turn a pass into a flake.
 */
const url =
  process.env.DATA_DATABASE_URL ?? "postgres://simitless:simitless@localhost:5433/simitless_data";

const connect = () =>
  postgres(url, { max: 1, idle_timeout: 0, max_lifetime: null, onnotice: () => {} });

async function databaseReachable(): Promise<boolean> {
  const probe = postgres(url, { max: 1, connect_timeout: 3, onnotice: () => {} });
  try {
    await probe`SELECT 1`;
    return true;
  } catch {
    return false;
  } finally {
    await probe.end({ timeout: 1 });
  }
}

const reachable = await databaseReachable();
/** A second "instance": its own connection, holding a key by hand. */
const other = reachable ? connect() : null;

afterAll(async () => {
  await other?.end({ timeout: 5 });
});

async function holdByHand(key: number): Promise<void> {
  await other!`SELECT pg_advisory_lock(${JOB_LOCK_NAMESPACE}::int, ${key}::int)`;
}
async function releaseByHand(key: number): Promise<void> {
  await other!`SELECT pg_advisory_unlock(${JOB_LOCK_NAMESPACE}::int, ${key}::int)`;
}
async function freeNow(key: number): Promise<boolean> {
  const [row] = await other!<{ ok: boolean }[]>`
    SELECT pg_try_advisory_lock(${JOB_LOCK_NAMESPACE}::int, ${key}::int) AS ok
  `;
  if (row?.ok) await releaseByHand(key);
  return row?.ok === true;
}

describe.skipIf(!reachable)("runExclusive — one instance per nightly run", () => {
  it("runs the work when nobody holds the job, and lets go afterwards", async () => {
    const result = await runExclusive("backups", async () => 42, { minHoldMs: 0, connect });
    expect(result).toEqual({ ran: true, value: 42 });
    expect(await freeNow(JOB_LOCK_KEYS.backups)).toBe(true);
  });

  it("skips — without calling the work — while another instance holds it", async () => {
    await holdByHand(JOB_LOCK_KEYS.dormancy);
    try {
      let called = false;
      const result = await runExclusive(
        "dormancy",
        async () => {
          called = true;
        },
        { minHoldMs: 0, connect },
      );
      expect(result).toEqual({ ran: false });
      expect(called).toBe(false);
    } finally {
      await releaseByHand(JOB_LOCK_KEYS.dormancy);
    }
  });

  it("releases the lock when the work throws, and rethrows", async () => {
    await expect(
      runExclusive(
        "reaper",
        async () => {
          throw new Error("boom");
        },
        { minHoldMs: 0, connect },
      ),
    ).rejects.toThrow("boom");
    expect(await freeNow(JOB_LOCK_KEYS.reaper)).toBe(true);
  });

  /**
   * The reason the hold exists: a pass with nothing to do finishes in
   * milliseconds, and an instance whose cron fired a moment later must still
   * find the lock taken rather than run the same night's pass again.
   */
  it("keeps holding for the minimum even when the work was instant", async () => {
    // Ordered by signals rather than by sleeps: "the first pass has finished"
    // is the moment under test, and a timer guessing at it flakes on a busy
    // machine. The late instance's connection is opened beforehand so its
    // attempt lands inside the hold whatever connecting costs.
    const lateConnection = connect();
    await lateConnection`SELECT 1`;
    let finished!: () => void;
    const passDone = new Promise<void>((resolve) => {
      finished = resolve;
    });
    const first = runExclusive(
      "domainRecheck",
      async () => {
        finished();
        return "done";
      },
      { minHoldMs: 1_500, connect },
    );
    await passDone;
    const late = await runExclusive("domainRecheck", async () => "again", {
      minHoldMs: 0,
      connect: () => lateConnection,
    });
    expect(late).toEqual({ ran: false });
    expect(await first).toEqual({ ran: true, value: "done" });
    expect(await freeNow(JOB_LOCK_KEYS.domainRecheck)).toBe(true);
  });
});

describe.skipIf(!reachable)("leaderLock — one scanner across the fleet", () => {
  it("elects one leader, keeps it, and hands over when it goes away", async () => {
    const a = leaderLock("workflowScheduler", connect);
    const b = leaderLock("workflowScheduler", connect);
    try {
      expect(await a.isLeader()).toBe(true);
      expect(await b.isLeader()).toBe(false);
      // Asked every minute: stays leader, and must not stack re-entrant
      // acquisitions — otherwise releasing would take as many unlocks.
      expect(await a.isLeader()).toBe(true);
      expect(await a.isLeader()).toBe(true);
      expect(await b.isLeader()).toBe(false);
      await a.release();
      expect(await b.isLeader()).toBe(true);
    } finally {
      await a.release();
      await b.release();
    }
  });

  /**
   * A leader whose connection died has lost its lock whatever it last saw.
   * Trusting a cached "yes" here is how two instances both end up scanning.
   */
  it("notices a lost connection instead of trusting its last answer", async () => {
    const a = leaderLock("connectorScheduler", connect);
    const b = leaderLock("connectorScheduler", connect);
    try {
      expect(await a.isLeader()).toBe(true);
      // The form that waits. `pg_terminate_backend(pid)` returns once the
      // signal is sent, not once the backend has gone, and until it has gone
      // it still holds its lock: asked at once, the lock was still held in 18
      // of 300 tries on this database. The next line would then find no
      // leader, and this test said so once, in a run where the database was
      // busy. Given a timeout, the call returns when the backend has exited.
      await other!`
        SELECT pg_terminate_backend(pid, 5000) FROM pg_locks
        WHERE locktype = 'advisory' AND classid = ${JOB_LOCK_NAMESPACE}::int::oid
          AND objid = ${JOB_LOCK_KEYS.connectorScheduler}::int::oid AND objsubid = 2
      `;
      expect(await b.isLeader()).toBe(true);
      expect(await a.isLeader()).toBe(false);
    } finally {
      await a.release();
      await b.release();
    }
  });
});
