import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../config";
import { AiCapacityError, aiQueueStats, resetAiQueue, runQueued } from "./queue";

/**
 * The gate in front of a model you run yourself.
 *
 * Every case here is about overload, because overload is the only state in
 * which this code does anything: below capacity it must be invisible, and
 * above it the difference between a queue and a pile is the whole point.
 */

const original = {
  concurrency: env.AI_MAX_CONCURRENCY,
  wait: env.AI_QUEUE_MAX_WAIT_MS,
  depth: env.AI_QUEUE_MAX_DEPTH,
};

/** A task that finishes only when told to. */
function deferred(): { promise: Promise<string>; finish: () => void } {
  let finish!: () => void;
  const promise = new Promise<string>((resolve) => {
    finish = () => resolve("done");
  });
  return { promise, finish };
}

beforeEach(() => {
  resetAiQueue();
  env.AI_MAX_CONCURRENCY = 2;
  env.AI_QUEUE_MAX_WAIT_MS = 50;
  env.AI_QUEUE_MAX_DEPTH = 100;
});

afterEach(() => {
  resetAiQueue();
  env.AI_MAX_CONCURRENCY = original.concurrency;
  env.AI_QUEUE_MAX_WAIT_MS = original.wait;
  env.AI_QUEUE_MAX_DEPTH = original.depth;
});

describe("when capacity is unbounded", () => {
  it("does nothing at all", async () => {
    // The default, and what every hosted-API deployment runs. Nobody should
    // pay for this machinery unless they are running a model themselves.
    env.AI_MAX_CONCURRENCY = 0;
    const started: number[] = [];
    const tasks = [0, 1, 2, 3, 4].map((index) =>
      runQueued(async () => {
        started.push(index);
        return index;
      }),
    );
    expect(await Promise.all(tasks)).toEqual([0, 1, 2, 3, 4]);
    expect(started).toHaveLength(5);
    expect(aiQueueStats()).toMatchObject({ running: 0, waiting: 0, capacity: 0 });
  });
});

describe("when capacity is bounded", () => {
  it("runs up to the limit at once and makes the rest wait", async () => {
    const first = deferred();
    const second = deferred();
    const third = deferred();
    let thirdStarted = false;

    void runQueued(() => first.promise);
    void runQueued(() => second.promise);
    const queued = runQueued(async () => {
      thirdStarted = true;
      return third.promise;
    });
    await vi.waitFor(() => expect(aiQueueStats().running).toBe(2));

    // The third has not run: an inference box given more than it can serve
    // serves all of them badly, which is the failure this exists to prevent.
    expect(thirdStarted).toBe(false);
    expect(aiQueueStats().waiting).toBe(1);

    first.finish();
    await vi.waitFor(() => expect(thirdStarted).toBe(true));
    second.finish();
    third.finish();
    await queued;
  });

  it("releases the slot when the task throws", async () => {
    // A leaked slot is permanent: capacity would fall by one for the life of
    // the process every time a provider returned an error, and the platform
    // would grind to a halt over a week without anything logging why.
    await expect(
      runQueued(async () => {
        throw new Error("provider exploded");
      }),
    ).rejects.toThrow("provider exploded");
    expect(aiQueueStats().running).toBe(0);

    const fine = await runQueued(async () => "ok");
    expect(fine).toBe("ok");
  });

  it("admits waiters in the order they arrived", async () => {
    env.AI_MAX_CONCURRENCY = 1;
    env.AI_QUEUE_MAX_WAIT_MS = 2_000;
    const blocker = deferred();
    void runQueued(() => blocker.promise);
    await vi.waitFor(() => expect(aiQueueStats().running).toBe(1));

    const order: string[] = [];
    const a = runQueued(async () => void order.push("a"));
    const b = runQueued(async () => void order.push("b"));
    const c = runQueued(async () => void order.push("c"));
    await vi.waitFor(() => expect(aiQueueStats().waiting).toBe(3));

    blocker.finish();
    await Promise.all([a, b, c]);
    // Not an aesthetic preference: without FIFO a steady arrival rate lets
    // newcomers jump a queue of people already waiting, and a loaded system
    // stops feeling slow and starts feeling arbitrary.
    expect(order).toEqual(["a", "b", "c"]);
  });
});

describe("the two bounds on waiting", () => {
  it("gives up after AI_QUEUE_MAX_WAIT_MS, with something a client can act on", async () => {
    env.AI_MAX_CONCURRENCY = 1;
    env.AI_QUEUE_MAX_WAIT_MS = 30;
    const blocker = deferred();
    void runQueued(() => blocker.promise);
    await vi.waitFor(() => expect(aiQueueStats().running).toBe(1));

    const refused = runQueued(async () => "never");
    await expect(refused).rejects.toBeInstanceOf(AiCapacityError);
    await refused.catch((error: AiCapacityError) => {
      // 503 rather than 500: this is capacity, not a fault, and a client that
      // cannot tell them apart cannot back off correctly.
      expect(error.statusCode).toBe(503);
      expect(error.retryAfter).toBeGreaterThan(0);
    });
    blocker.finish();
  });

  it("refuses immediately once the queue is full, rather than growing", async () => {
    // A queue with no depth bound turns overload into a memory leak plus a
    // pile of requests nobody is waiting for any more.
    env.AI_MAX_CONCURRENCY = 1;
    env.AI_QUEUE_MAX_WAIT_MS = 2_000;
    env.AI_QUEUE_MAX_DEPTH = 2;
    const blocker = deferred();
    void runQueued(() => blocker.promise);
    await vi.waitFor(() => expect(aiQueueStats().running).toBe(1));

    const first = runQueued(async () => "a");
    const second = runQueued(async () => "b");
    await vi.waitFor(() => expect(aiQueueStats().waiting).toBe(2));

    await expect(runQueued(async () => "c")).rejects.toThrow(/queue is full/);

    blocker.finish();
    expect(await Promise.all([first, second])).toEqual(["a", "b"]);
  });

  it("a caller that timed out does not consume the slot it was waiting for", async () => {
    // The subtle one. A timed-out waiter stays in the array until it is
    // stepped over; if release handed it the slot anyway, capacity would be
    // silently spent on somebody who had already gone.
    env.AI_MAX_CONCURRENCY = 1;
    env.AI_QUEUE_MAX_WAIT_MS = 25;
    const blocker = deferred();
    void runQueued(() => blocker.promise);
    await vi.waitFor(() => expect(aiQueueStats().running).toBe(1));

    const abandoned = runQueued(async () => "gone");
    await expect(abandoned).rejects.toBeInstanceOf(AiCapacityError);

    blocker.finish();
    // The slot goes to a real caller, not to the ghost.
    await expect(runQueued(async () => "real")).resolves.toBe("real");
    expect(aiQueueStats()).toMatchObject({ running: 0, waiting: 0 });
  });
});
