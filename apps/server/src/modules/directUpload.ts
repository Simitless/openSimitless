/**
 * Uploading straight to object storage, without the bytes passing through us.
 *
 * The proxy upload (`POST …/files`) reads the whole file into server memory
 * with `part.toBuffer()`. That is fine for an avatar and impossible for the
 * files this platform is actually asked to hold: legacy customers collaborated
 * on video and 3D assets running to multiple gigabytes. Twenty concurrent
 * uploads of a 2 GB file is not a tuning problem, it is forty gigabytes of RSS
 * on a box that also has to answer queries.
 *
 * So for the S3 driver the browser talks to the bucket directly, and the
 * server's job is reduced to the two things only it can do: **decide the key**
 * and **say who may write it**. The bytes never touch us, and the size ceiling
 * stops being a function of our memory.
 *
 * ## Why multipart, and not one presigned PUT
 *
 * A single presigned PUT tops out at 5 GB and cannot resume. A 4 GB upload
 * that fails at 95% starts again from zero, which over a real office
 * connection is not an edge case — it is Tuesday. S3 multipart uploads split
 * the file into independently-signed parts: they can go in parallel, a failed
 * part is retried alone, and the ceiling rises to 5 TB.
 *
 * Small files still use a single PUT. Multipart costs three round trips and
 * has a floor of 5 MiB per part; below the threshold that is all overhead.
 *
 * ## What the client is NOT trusted with
 *
 * The key. Ever. A client that names its own object can write over another
 * workspace's file, or plant something at a path the reader trusts. The server
 * mints it with `buildStorageKey` — the same function the proxy path uses, so
 * both produce the same shape — and signs a URL for *that* key only. The
 * declared size is likewise a claim, not a fact: it decides the plan, and the
 * completion step reads the object's real size back before anything is stored
 * against the record.
 */

/**
 * S3's floor for every part except the last. Parts smaller than this are
 * rejected at completion — after the whole upload — so it is a hard input to
 * the plan rather than a tuning knob.
 */
export const MIN_PART_BYTES = 5 * 1024 * 1024;

/**
 * What we actually use as the smallest part: comfortably above the floor, so
 * one file's arithmetic can never land a part under it, and large enough that
 * a gigabyte is ~128 requests rather than ~1600.
 */
export const DEFAULT_PART_BYTES = 8 * 1024 * 1024;

/** S3's hard limit on parts in one upload. */
export const MAX_PARTS = 10_000;

/**
 * Below this, one PUT. Multipart's three round trips and 5 MiB floor buy
 * nothing for a file that fits in a single request comfortably.
 */
export const MULTIPART_THRESHOLD_BYTES = 16 * 1024 * 1024;

export interface MultipartPlan {
  partSize: number;
  partCount: number;
}

/**
 * How to cut a file of `size` bytes into parts.
 *
 * Doubling from `DEFAULT_PART_BYTES` until the count fits, rather than
 * dividing `size` by `MAX_PARTS`: division produces an awkward part size that
 * differs for every file, and every part boundary is a number the client and
 * the server have to agree on exactly. Powers of two of a fixed base are the
 * same handful of values for every upload, which is far easier to reason
 * about when a part goes missing.
 *
 * A 1 GB file is 128 × 8 MiB. A 100 GB file is 6400 × 16 MiB. The largest
 * plan this produces is 10,000 parts of 512 MiB, which is 5 TB — S3's own
 * ceiling, reached rather than exceeded.
 */
export function planMultipart(size: number): MultipartPlan {
  const bytes = Math.max(0, Math.floor(size));
  let partSize = DEFAULT_PART_BYTES;
  while (Math.ceil(bytes / partSize) > MAX_PARTS) partSize *= 2;
  // At least one part even for an empty file: S3 has no zero-part upload, and
  // a plan of zero parts would complete an upload that never wrote anything.
  return { partSize, partCount: Math.max(1, Math.ceil(bytes / partSize)) };
}

/** Whether a file of this size is worth the multipart round trips. */
export function needsMultipart(size: number): boolean {
  return size > MULTIPART_THRESHOLD_BYTES;
}

/**
 * One part's byte range, as the client will slice it.
 *
 * Exported so the server-side plan and the browser's `Blob.slice` are derived
 * from one function rather than two implementations of the same arithmetic —
 * an off-by-one here corrupts the assembled file in a way that only shows up
 * on playback of a large asset.
 */
export function partRange(
  partNumber: number,
  plan: MultipartPlan,
  size: number,
): { start: number; end: number } {
  const start = (partNumber - 1) * plan.partSize;
  return { start, end: Math.min(start + plan.partSize, size) };
}
