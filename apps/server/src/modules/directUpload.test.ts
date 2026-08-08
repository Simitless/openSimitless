import { describe, expect, it } from "vitest";
import {
  DEFAULT_PART_BYTES,
  MAX_PARTS,
  MIN_PART_BYTES,
  MULTIPART_THRESHOLD_BYTES,
  needsMultipart,
  partRange,
  planMultipart,
} from "./directUpload";

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

/**
 * The arithmetic that decides how a multi-gigabyte file is cut up.
 *
 * Worth pinning precisely because every one of these numbers is a contract
 * with S3 rather than a preference: a part under 5 MiB is rejected at
 * *completion*, after the whole file has been uploaded, and more than 10,000
 * parts cannot be assembled at all. Both failures arrive at the end of a long
 * upload, which is the worst possible time to discover them.
 */

describe("planMultipart", () => {
  it("never plans a part below S3's floor", () => {
    // The one rule that fails after the upload rather than before it.
    for (const size of [0, 1, MIB, 100 * MIB, GIB, 100 * GIB, 5 * 1024 * GIB]) {
      expect(planMultipart(size).partSize, `${size} bytes`).toBeGreaterThanOrEqual(MIN_PART_BYTES);
    }
  });

  it("never plans more parts than S3 will assemble", () => {
    for (const size of [GIB, 80 * GIB, 500 * GIB, 5 * 1024 * GIB]) {
      expect(planMultipart(size).partCount, `${size} bytes`).toBeLessThanOrEqual(MAX_PARTS);
    }
  });

  it("uses the default part size while the count fits", () => {
    expect(planMultipart(GIB)).toEqual({ partSize: DEFAULT_PART_BYTES, partCount: 128 });
  });

  it("doubles the part size rather than shrinking below the count limit", () => {
    // 10_000 × 8 MiB is 80 GiB; one byte past that has to move up a step.
    const atLimit = planMultipart(MAX_PARTS * DEFAULT_PART_BYTES);
    expect(atLimit).toEqual({ partSize: DEFAULT_PART_BYTES, partCount: MAX_PARTS });
    expect(planMultipart(MAX_PARTS * DEFAULT_PART_BYTES + 1).partSize).toBe(DEFAULT_PART_BYTES * 2);
  });

  it("reaches 5 TB, which is S3's own ceiling", () => {
    const plan = planMultipart(5 * 1024 * GIB);
    expect(plan.partCount).toBeLessThanOrEqual(MAX_PARTS);
    expect(plan.partSize * plan.partCount).toBeGreaterThanOrEqual(5 * 1024 * GIB);
  });

  it("plans one part for an empty file", () => {
    // Zero parts would complete an upload that never wrote anything, and S3
    // has no zero-part upload to express it with.
    expect(planMultipart(0).partCount).toBe(1);
  });

  it("covers the whole file, with no gap and no overlap", () => {
    for (const size of [1, MIB, 20 * MIB, GIB + 7]) {
      const plan = planMultipart(size);
      let covered = 0;
      let previousEnd = 0;
      for (let part = 1; part <= plan.partCount; part++) {
        const { start, end } = partRange(part, plan, size);
        expect(start, `part ${part} of ${size}`).toBe(previousEnd);
        covered += end - start;
        previousEnd = end;
      }
      expect(covered, `${size} bytes`).toBe(size);
      expect(previousEnd).toBe(size);
    }
  });

  it("treats a negative or fractional size as bytes it can plan for", () => {
    // These arrive from a request body. A plan of NaN parts would loop
    // forever; a negative one would sign nothing and complete an empty object.
    expect(planMultipart(-1).partCount).toBe(1);
    expect(planMultipart(MIB + 0.5).partCount).toBe(1);
  });
});

describe("needsMultipart", () => {
  it("keeps small files on the single-request path", () => {
    // Three round trips and a 5 MiB floor buy nothing for a file that fits in
    // one request.
    expect(needsMultipart(0)).toBe(false);
    expect(needsMultipart(MULTIPART_THRESHOLD_BYTES)).toBe(false);
  });

  it("splits anything past the threshold", () => {
    expect(needsMultipart(MULTIPART_THRESHOLD_BYTES + 1)).toBe(true);
    expect(needsMultipart(4 * GIB)).toBe(true);
  });

  it("splits every file large enough to exceed a single PUT's own limit", () => {
    // S3 refuses a single PUT over 5 GB outright, so the threshold must be
    // well below it — a file that took the single path at 6 GB would fail at
    // the very end for a reason nothing in our code mentions.
    expect(MULTIPART_THRESHOLD_BYTES).toBeLessThan(5 * 1024 * GIB);
    expect(needsMultipart(5 * GIB)).toBe(true);
  });
});
