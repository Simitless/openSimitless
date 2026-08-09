import { env } from "../../config";

/**
 * A bounded number of AI calls in flight at once, with an honest queue behind
 * it.
 *
 * ## Why this exists
 *
 * Against a hosted API, concurrency is somebody else's problem: you send a
 * request, they scale. Against **your own model** — llama.cpp, vLLM or Ollama
 * on a machine you rent — it is the whole problem. A box that serves four
 * concurrent completions comfortably will, given forty, serve all forty badly:
 * every one slows to a crawl, none finishes, and requests time out in a heap
 * while the GPU thrashes. Inference degrades under overload in a way that web
 * servers do not.
 *
 * So the free tier, which is the tier that would run on hardware you own,
 * needs a gate rather than a hope. `AI_MAX_CONCURRENCY` is that gate.
 *
 * ## Why a queue rather than a refusal
 *
 * Refusing at capacity is the hard wall COMMERCIAL.md §3.1 argues against, and
 * for a free tier it is the wall at exactly the moment somebody is evaluating
 * the product. Waiting eight seconds for a suggestion is a fine experience if
 * the interface says that is what is happening. Being told "try again later"
 * is not.
 *
 * But a queue with no bound is worse than a refusal, because it converts
 * overload into a memory leak and a pile of requests whose callers gave up
 * long ago. So the queue is bounded twice — by depth and by how long any one
 * caller will wait — and past either bound it says so plainly, with a status
 * a client can act on.
 *
 * ## Off by default
 *
 * `AI_MAX_CONCURRENCY=0` means unbounded, which is right for a hosted API and
 * for every self-hoster using their own key. Nobody pays the cost of this
 * machinery unless they are running a model whose capacity is finite and
 * theirs.
 *
 * ## Not `credentialPool`, and not `rateLimit`
 *
 * Both of those bound calls *per unit of time* — N uses per key per window —
 * which is the shape an external service's terms take. This bounds calls **in
 * flight at once**, which is the shape hardware takes: a GPU does not care how
 * many completions it served this minute, only how many it is holding now. A
 * rate limiter set loosely enough to permit the throughput would still allow
 * every one of those calls to arrive simultaneously, which is precisely the
 * state that makes an inference server useless.
 */

/** A caller waiting for a slot. */
interface Waiter {
  resolve: () => void;
  reject: (error: Error) => void;
  /** Cleared when the waiter is admitted; used to cancel the timeout. */
  timer: NodeJS.Timeout;
  /** Set once admitted or rejected, so neither path can fire twice. */
  settled: boolean;
}

let running = 0;
const waiting: Waiter[] = [];

export interface QueueStats {
  /** Calls in flight. */
  running: number;
  /** Callers waiting for a slot. */
  waiting: number;
  /** `AI_MAX_CONCURRENCY`; 0 means unbounded and the queue is inert. */
  capacity: number;
}

export function aiQueueStats(): QueueStats {
  return { running, waiting: waiting.length, capacity: env.AI_MAX_CONCURRENCY };
}

/** An error a route should answer 503 to, rather than 500. */
export class AiCapacityError extends Error {
  readonly statusCode = 503;
  /** Seconds — a hint for `Retry-After`, so a client backs off sensibly. */
  readonly retryAfter: number;
  constructor(message: string, retryAfter: number) {
    super(message);
    this.name = "AiCapacityError";
    this.retryAfter = retryAfter;
  }
}

/** Admit the next waiter, skipping any that already gave up. */
function admitNext(): void {
  while (waiting.length > 0 && running < env.AI_MAX_CONCURRENCY) {
    const next = waiting.shift();
    if (!next || next.settled) continue;
    next.settled = true;
    clearTimeout(next.timer);
    running += 1;
    next.resolve();
  }
}

/**
 * Wait for a slot, or throw `AiCapacityError`.
 *
 * Separated from `runQueued` so the two bounds can be tested without a task
 * to run — the interesting behaviour here is entirely about who waits, who is
 * refused, and in what order.
 */
async function acquire(): Promise<void> {
  if (env.AI_MAX_CONCURRENCY <= 0) return; // unbounded: the queue is inert
  if (running < env.AI_MAX_CONCURRENCY && waiting.length === 0) {
    running += 1;
    return;
  }
  // Checked before enqueuing rather than after: a queue that accepts everybody
  // and then rejects on a timer holds the memory anyway.
  if (waiting.length >= env.AI_QUEUE_MAX_DEPTH) {
    throw new AiCapacityError(
      `the AI queue is full (${waiting.length} waiting); try again shortly`,
      Math.ceil(env.AI_QUEUE_MAX_WAIT_MS / 1000),
    );
  }
  await new Promise<void>((resolve, reject) => {
    const waiter: Waiter = {
      resolve,
      reject,
      settled: false,
      timer: setTimeout(() => {
        if (waiter.settled) return;
        waiter.settled = true;
        // Left in the array — `admitNext` skips settled waiters rather than
        // paying a splice here, which would be O(n) on every timeout.
        reject(
          new AiCapacityError(
            `waited ${Math.round(env.AI_QUEUE_MAX_WAIT_MS / 1000)}s for AI capacity; try again shortly`,
            Math.ceil(env.AI_QUEUE_MAX_WAIT_MS / 1000),
          ),
        );
      }, env.AI_QUEUE_MAX_WAIT_MS),
    };
    waiting.push(waiter);
  });
}

/** Give a slot back and let the next caller in. */
function release(): void {
  if (env.AI_MAX_CONCURRENCY <= 0) return;
  running = Math.max(0, running - 1);
  admitNext();
}

/**
 * Run `task` holding one of the capacity slots.
 *
 * FIFO: a caller that arrived first is admitted first, including ahead of one
 * that arrives while a slot is free. Without that check in `acquire`, a steady
 * arrival rate would let newcomers jump a queue of people already waiting —
 * which is the failure that makes a loaded system feel arbitrary rather than
 * slow.
 *
 * The slot is released whatever the task does, including throwing, because a
 * leaked slot is permanent: capacity would fall by one for the life of the
 * process, every time a provider returned an error.
 */
export async function runQueued<T>(task: () => Promise<T>): Promise<T> {
  await acquire();
  try {
    return await task();
  } finally {
    release();
  }
}

/** Test seam: drop every waiter and reset the counters. */
export function resetAiQueue(): void {
  for (const waiter of waiting) {
    if (waiter.settled) continue;
    waiter.settled = true;
    clearTimeout(waiter.timer);
    waiter.reject(new AiCapacityError("queue reset", 1));
  }
  waiting.length = 0;
  running = 0;
}
