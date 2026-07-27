import { describe, expect, it } from "vitest";
import { acquireCredentialKey, asCredentialRateLimit } from "./credentialPool";
import { encryptSecret } from "./credentials";
import type { DataDb } from "../db/routing";

/**
 * The pool against a stub row source and the REAL in-memory rate limiter —
 * the same window arithmetic production uses without Redis. Windows are kept
 * tiny (100–200 ms) so queue tests run in real time without fakes.
 */

let uniqueCounter = 0;

function stubDb(row: {
  ciphertext: string;
  extraCiphertexts?: { ciphertext: string; hint: string }[];
  rateLimit?: unknown;
}): DataDb {
  const result = [{ extraCiphertexts: [], rateLimit: null, ...row }];
  // Only the select().from().where().limit() chain the pool uses.
  const chain = {
    select: () => chain,
    from: () => chain,
    where: () => chain,
    limit: async () => result,
  };
  return chain as unknown as DataDb;
}

/** Each test gets its own credential name so rate-limit windows never collide. */
const freshName = () => `TEST_${process.pid}_${uniqueCounter++}`;

describe("asCredentialRateLimit", () => {
  it("accepts sane configs and defaults the strategy to spill", () => {
    expect(asCredentialRateLimit({ max: 10, windowSeconds: 60 })).toEqual({
      max: 10,
      windowSeconds: 60,
      strategy: "spill",
    });
    expect(
      asCredentialRateLimit({ max: 1, windowSeconds: 1, strategy: "roundrobin" })?.strategy,
    ).toBe("roundrobin");
  });

  it("rejects nonsense rather than limping along with it", () => {
    for (const bad of [
      null,
      {},
      { max: 0, windowSeconds: 60 },
      { max: 5 },
      { max: 5, windowSeconds: 0 },
      { max: 2.5, windowSeconds: 60 },
      "10/min",
    ]) {
      expect(asCredentialRateLimit(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("acquireCredentialKey", () => {
  it("returns the primary key directly when no limit is configured", async () => {
    const db = stubDb({ ciphertext: encryptSecret("key-one") });
    expect(await acquireCredentialKey(db, "ws", freshName())).toBe("key-one");
  });

  it("throws a name-only error for an unknown credential", async () => {
    const empty = {
      select: () => empty,
      from: () => empty,
      where: () => empty,
      limit: async () => [],
    };
    await expect(acquireCredentialKey(empty as unknown as DataDb, "ws", "NOPE")).rejects.toThrow(
      'unknown credential "NOPE"',
    );
  });

  it("spills to the next key when the first key's window is full", async () => {
    const name = freshName();
    const db = stubDb({
      ciphertext: encryptSecret("key-one"),
      extraCiphertexts: [{ ciphertext: encryptSecret("key-two"), hint: "-two" }],
      rateLimit: { max: 2, windowSeconds: 60, strategy: "spill" },
    });
    // Allowance of 2 per key: draws 1-2 use key one, 3-4 spill to key two.
    const draws = [];
    for (let i = 0; i < 4; i++) draws.push(await acquireCredentialKey(db, "ws", name));
    expect(draws).toEqual(["key-one", "key-one", "key-two", "key-two"]);
  });

  it("queues when every key is exhausted, and serves when the window turns", async () => {
    const name = freshName();
    // Allowance 2 per 1s window: drain it, then verify the third call WAITS
    // rather than failing, completing once the window rolls.
    const limited = stubDb({
      ciphertext: encryptSecret("only-key"),
      rateLimit: { max: 2, windowSeconds: 1 },
    });
    expect(await acquireCredentialKey(limited, "ws", name)).toBe("only-key");
    expect(await acquireCredentialKey(limited, "ws", name)).toBe("only-key");
    const started = Date.now();
    const third = await acquireCredentialKey(limited, "ws", name);
    const waited = Date.now() - started;
    expect(third).toBe("only-key");
    expect(waited, "the third draw must wait for the next window, not fail").toBeGreaterThan(300);
  }, 10_000);

  it("keeps FIFO order among queued waiters", async () => {
    const name = freshName();
    const db = stubDb({
      ciphertext: encryptSecret("k"),
      rateLimit: { max: 1, windowSeconds: 1 },
    });
    const order: number[] = [];
    // First draw eats the window; the next three queue and must resolve in order.
    await acquireCredentialKey(db, "ws", name);
    await Promise.all(
      [1, 2, 3].map((rank) =>
        acquireCredentialKey(db, "ws", name).then(() => {
          order.push(rank);
        }),
      ),
    );
    expect(order).toEqual([1, 2, 3]);
  }, 15_000);
});
