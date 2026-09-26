import { Inflate } from "fflate";

/**
 * Reading chosen entries out of an uploaded zip, with a ceiling on what they
 * expand to.
 *
 * ## Why not `unzipSync`
 *
 * The v1 importer used to call `unzipSync` on the whole upload. That inflates
 * *every* entry — a v1 export carries its attachments under `files/`, which the
 * importer never reads — and it has no ceiling: a 200 MB upload of deflate at
 * its ~1000:1 limit is hundreds of gigabytes, and one request took the shared
 * API process down with it.
 *
 * `unzipSync`'s `filter` fixes the first problem and not the second. It sizes
 * each output buffer from the archive's *declared* uncompressed size, which
 * the uploader writes; declare 1 KB and ship a bomb, and fflate keeps decoding
 * the whole stream into a buffer it silently stops writing to — the memory is
 * bounded, the CPU is not.
 *
 * So the central directory is walked here, only wanted entries are inflated,
 * and they are inflated in small slices with the bytes *actually produced*
 * counted as they arrive. Nothing the archive says about itself is trusted to
 * bound the work; the declared size is used only to refuse early.
 *
 * Deliberately narrow: stored and deflate, no zip64, no encryption. A v1 export
 * is written by JSZip, which produces nothing else, and the upload is capped
 * below the size where zip64 would be needed.
 */

export interface ZipLimits {
  /** Most bytes one entry may expand to. */
  perEntry: number;
  /** Most bytes all wanted entries together may expand to. */
  total: number;
}

/** The archive would expand past a limit. A 413, not a malformed file. */
export class ArchiveTooLarge extends Error {
  constructor(readonly limit: number) {
    super(`archive expands past ${limit} bytes`);
    this.name = "ArchiveTooLarge";
  }
}

/**
 * Compressed bytes handed to the inflater per step. Deflate's worst case is
 * about 1032:1, so one step can overshoot a limit by ~16 MB at most before the
 * count catches it — small next to the limits, and the cost of not trusting
 * the header.
 */
const SLICE = 16 * 1024;

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

const u16 = (bytes: Uint8Array, at: number) => bytes[at]! | (bytes[at + 1]! << 8);
const u32 = (bytes: Uint8Array, at: number) =>
  (bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24)) >>> 0;

function fail(message: string): never {
  throw new Error(`not a readable zip: ${message}`);
}

/** The end-of-central-directory record: the last 22 bytes plus a comment of up to 64 KB. */
function findEnd(bytes: Uint8Array): number {
  const floor = Math.max(0, bytes.length - 22 - 0xffff);
  for (let at = bytes.length - 22; at >= floor; at -= 1) if (u32(bytes, at) === EOCD) return at;
  return fail("no end-of-central-directory record");
}

function inflateCounted(data: Uint8Array, budget: number, limit: number): Uint8Array {
  const chunks: Uint8Array[] = [];
  let produced = 0;
  const inflater = new Inflate((chunk) => {
    produced += chunk.length;
    if (produced > budget) throw new ArchiveTooLarge(limit);
    chunks.push(chunk);
  });
  if (data.length === 0) inflater.push(new Uint8Array(0), true);
  for (let at = 0; at < data.length; at += SLICE)
    inflater.push(data.subarray(at, at + SLICE), at + SLICE >= data.length);
  const out = new Uint8Array(produced);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/**
 * The wanted entries, by path, inflated under `limits`.
 *
 * The map has a null prototype: its keys are file names somebody else chose,
 * and `__proto__.json` is a file name.
 */
export function readZipEntries(
  bytes: Uint8Array,
  wanted: (path: string) => boolean,
  limits: ZipLimits,
): Record<string, Uint8Array> {
  const end = findEnd(bytes);
  const count = u16(bytes, end + 10);
  const directory = u32(bytes, end + 16);
  if (count === 0xffff || directory === 0xffffffff) fail("zip64 archives are not supported");
  const names = new TextDecoder();
  const files: Record<string, Uint8Array> = Object.create(null);
  let remaining = limits.total;
  let at = directory;
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > bytes.length || u32(bytes, at) !== CENTRAL) fail("central directory is damaged");
    const flags = u16(bytes, at + 8);
    const method = u16(bytes, at + 10);
    const compressedSize = u32(bytes, at + 20);
    const declaredSize = u32(bytes, at + 24);
    const nameLength = u16(bytes, at + 28);
    const local = u32(bytes, at + 42);
    const path = names.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + u16(bytes, at + 30) + u16(bytes, at + 32);
    if (!wanted(path)) continue;

    if (flags & 1) fail(`${path} is encrypted`);
    const budget = Math.min(limits.perEntry, remaining);
    const limit = budget === remaining ? limits.total : limits.perEntry;
    // Honest archives say how big an entry is; refusing on that is free.
    // Dishonest ones are caught by the count below, not by this.
    if (declaredSize > budget) throw new ArchiveTooLarge(limit);
    if (local + 30 > bytes.length || u32(bytes, local) !== LOCAL) fail(`${path} has no header`);
    const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
    if (start + compressedSize > bytes.length) fail(`${path} is truncated`);
    const data = bytes.subarray(start, start + compressedSize);

    let content: Uint8Array;
    if (method === 0) {
      if (data.length > budget) throw new ArchiveTooLarge(limit);
      content = data.slice();
    } else if (method === 8) {
      content = inflateCounted(data, budget, limit);
    } else {
      fail(`${path} uses compression method ${method}`);
    }
    remaining -= content.length;
    files[path] = content;
  }
  return files;
}
