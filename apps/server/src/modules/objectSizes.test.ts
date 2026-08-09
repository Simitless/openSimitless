import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_CACHED_SIZES,
  objectSizeOf,
  rememberObjectSize,
  resetObjectSizes,
} from "./objectSizes";

/**
 * The cache that lets an S3 download be attributed without a round trip.
 *
 * On S3 the bytes of a read never pass through this server, so the only figure
 * available is the size of the object whose download was authorised — and
 * looking that up per redirect would put a HEAD in front of every image on
 * every page. What makes the cache honest rather than a guess is the miss:
 * it returns null, and null is recorded as *unmeasured* rather than as zero or
 * as an estimate.
 */

beforeEach(() => resetObjectSizes());

describe("remembering how big an object is", () => {
  it("gives back what it was told", () => {
    rememberObjectSize("ws_1/app_1/typ_1/clip-1a2b3c4d.mov", 4096);
    expect(objectSizeOf("ws_1/app_1/typ_1/clip-1a2b3c4d.mov")).toBe(4096);
  });

  it("says null for an object it has never seen", () => {
    // Not 0. Zero is a size, and a caller that treated it as one would report
    // a workspace serving gigabytes as serving nothing.
    expect(objectSizeOf("ws_1/unknown.bin")).toBeNull();
  });

  it("keeps a zero-byte object distinct from an unknown one", () => {
    rememberObjectSize("ws_1/empty.txt", 0);
    expect(objectSizeOf("ws_1/empty.txt")).toBe(0);
    expect(objectSizeOf("ws_1/other.txt")).toBeNull();
  });

  it("refuses a size that is not one", () => {
    rememberObjectSize("ws_1/a.bin", Number.NaN);
    rememberObjectSize("ws_1/b.bin", -1);
    rememberObjectSize("", 10);
    expect(objectSizeOf("ws_1/a.bin")).toBeNull();
    expect(objectSizeOf("ws_1/b.bin")).toBeNull();
  });

  it("stays bounded, dropping the oldest first", () => {
    // The bound is the point: this is filled from the request path by
    // whatever anybody uploads or reads, so without it a long-lived process
    // accumulates an entry per object the platform has ever served.
    for (let index = 0; index < MAX_CACHED_SIZES + 10; index++)
      rememberObjectSize(`ws_1/file-${index}.bin`, index + 1);

    expect(objectSizeOf("ws_1/file-0.bin")).toBeNull();
    expect(objectSizeOf(`ws_1/file-${MAX_CACHED_SIZES + 9}.bin`)).toBe(MAX_CACHED_SIZES + 10);
  });

  it("re-recording a key does not grow the cache", () => {
    // Otherwise a single hot object would evict the entire rest of the cache
    // over a busy afternoon.
    for (let index = 0; index < 100; index++) rememberObjectSize("ws_1/hot.bin", index);
    rememberObjectSize("ws_1/cold.bin", 7);
    expect(objectSizeOf("ws_1/hot.bin")).toBe(99);
    expect(objectSizeOf("ws_1/cold.bin")).toBe(7);
  });
});
