import { storage } from "./storage";

/**
 * How big a stored object is, cheaply, for attributing egress.
 *
 * On S3 the bytes of a download never pass through this server — the request
 * is a 302 to a presigned URL, which is the whole reason direct reads scale.
 * So the only thing we can attribute is the size of the object whose download
 * we authorised, and the only way to learn that is a HEAD.
 *
 * A HEAD per redirect is not affordable: a gallery is dozens of redirects, and
 * each would grow by a round trip to the store for a number nobody is waiting
 * for. So:
 *
 *  - uploads record the size they already know, for free, on the way past;
 *  - a redirect for an unknown object is served **immediately** and counted as
 *    unmeasured, with a HEAD started in the background;
 *  - the next redirect for that object — and egress is dominated by objects
 *    served repeatedly — is attributed from the cache.
 *
 * The rule that keeps this honest is that a miss is never guessed at. It is
 * recorded as unmeasured, and `workspace_bandwidth.unmeasured` is what tells
 * an operator how much of a figure to believe.
 */

/**
 * Entries kept. A few thousand objects is a few hundred KB of strings and
 * numbers, and the working set of a busy workspace's images is far smaller —
 * this exists to bound a cache, not to size one.
 */
export const MAX_CACHED_SIZES = 20_000;

/**
 * Insertion-ordered, and evicted from the front: a `Map` in JavaScript keeps
 * insertion order, so the oldest key is the first one `keys()` yields. Not a
 * true LRU — a re-read does not promote — which for this workload is the
 * right cheapness: the miss costs one background HEAD, not a stall.
 */
const sizes = new Map<string, number>();

/** In flight, so a burst of redirects for one cold object heads it once. */
const learning = new Set<string>();

/** Record a size somebody already knew. */
export function rememberObjectSize(key: string, bytes: number): void {
  if (!key || !Number.isFinite(bytes) || bytes < 0) return;
  if (sizes.size >= MAX_CACHED_SIZES) {
    const oldest = sizes.keys().next();
    if (!oldest.done) sizes.delete(oldest.value);
  }
  sizes.set(key, bytes);
}

/** The cached size, or null when it has never been seen. Never blocks. */
export function objectSizeOf(key: string): number | null {
  return sizes.get(key) ?? null;
}

/**
 * Fill the cache for one key, in the background. Never throws, never awaited
 * by a request — a failure here must cost nothing but an unmeasured response.
 */
export function learnObjectSize(key: string): void {
  if (!key || sizes.has(key) || learning.has(key)) return;
  const head = storage.direct?.head;
  if (!head) return;
  learning.add(key);
  void storage.direct
    ?.head(key)
    .then((object) => {
      if (object) rememberObjectSize(key, object.size);
    })
    .catch(() => {})
    .finally(() => learning.delete(key));
}

/** Test seam: forget everything. */
export function resetObjectSizes(): void {
  sizes.clear();
  learning.clear();
}
