import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { convertLegacyApp, readLegacyExport } from "./legacyImport";
import { ArchiveTooLarge, readZipEntries } from "./zipRead";

/**
 * The zip-bomb guard, against archives crafted the way an attacker would:
 * compressible content whose headers *lie* about how big it is. An honest
 * header is refused before any work; the lying one is the case that matters,
 * because that is the one `unzipSync` trusted.
 */

const MB = 1024 * 1024;
const everything = () => true;

/** Overwrite every declared uncompressed size in the archive — both headers. */
function lie(zip: Uint8Array, size: number): Uint8Array {
  const out = zip.slice();
  const view = new DataView(out.buffer);
  for (let at = 0; at + 4 <= out.length; at += 1) {
    const signature = view.getUint32(at, true);
    if (signature === 0x04034b50) view.setUint32(at + 22, size, true);
    if (signature === 0x02014b50) view.setUint32(at + 24, size, true);
  }
  return out;
}

const zeros = (bytes: number) => new Uint8Array(bytes);

describe("readZipEntries", () => {
  it("reads deflated and stored entries alike", () => {
    const content = strToU8(JSON.stringify({ hello: "world" }));
    for (const level of [0, 6] as const) {
      const files = readZipEntries(zipSync({ "a.json": content }, { level }), everything, {
        perEntry: MB,
        total: MB,
      });
      expect(new TextDecoder().decode(files["a.json"])).toBe('{"hello":"world"}');
    }
  });

  it("stops a bomb whose header lies about its size, by counting what it produces", () => {
    // 16 MB of zeros deflates to a few KB; the header then claims 10 bytes.
    const bomb = lie(zipSync({ "data/t.json": zeros(16 * MB) }), 10);
    expect(() => readZipEntries(bomb, everything, { perEntry: MB, total: 4 * MB })).toThrow(
      ArchiveTooLarge,
    );
  });

  it("refuses an honest header before inflating anything", () => {
    const big = zipSync({ "data/t.json": zeros(2 * MB) });
    expect(() => readZipEntries(big, everything, { perEntry: MB, total: 4 * MB })).toThrow(
      ArchiveTooLarge,
    );
  });

  it("caps the entries together, not only one at a time", () => {
    const zip = zipSync({ "a.json": zeros(600 * 1024), "b.json": zeros(600 * 1024) });
    expect(() => readZipEntries(zip, everything, { perEntry: MB, total: MB })).toThrow(
      ArchiveTooLarge,
    );
  });

  it("never inflates an entry it was not asked for", () => {
    const zip = lie(zipSync({ "wanted.json": strToU8("[]"), "files/bomb.bin": zeros(16 * MB) }), 2);
    const files = readZipEntries(zip, (path) => path === "wanted.json", {
      perEntry: MB,
      total: MB,
    });
    expect(Object.keys(files)).toEqual(["wanted.json"]);
  });

  it("keys entries in a map with no prototype to pollute", () => {
    // fflate cannot *write* an entry called `__proto__` (its own bookkeeping
    // trips on the name), so write a same-length name and rename it in place.
    const zip = zipSync({ __proto_X: strToU8("x") });
    for (let at = 0; at + 9 <= zip.length; at += 1)
      if (new TextDecoder().decode(zip.subarray(at, at + 9)) === "__proto_X") zip[at + 8] = 0x5f;
    const files = readZipEntries(zip, everything, {
      perEntry: MB,
      total: MB,
    });
    expect(Object.getPrototypeOf(files)).toBeNull();
    expect(Object.keys(files)).toEqual(["__proto__"]);
  });

  it("says a non-zip is not a zip, rather than that it is too large", () => {
    const attempt = () =>
      readZipEntries(strToU8("PK not really"), everything, { perEntry: 1, total: 1 });
    expect(attempt).toThrow(/not a readable zip/);
    expect(attempt).not.toThrow(ArchiveTooLarge);
  });
});

describe("a v1 export through the guard", () => {
  const structure = JSON.stringify({
    application: { _id: "a1", name: "Chorale" },
    types: [{ _id: "tMembers", as: "table", name: "Members" }],
  });

  it("imports around a bomb hidden among the attachments", () => {
    const zip = lie(
      zipSync({ "structure.json": strToU8(structure), "files/types/x.bin": zeros(16 * MB) }),
      // The structure's own size is re-declared too; a lie in the *small*
      // direction is what this reader must not trust, so it still reads it.
      4,
    );
    expect(readLegacyExport(zip)?.structure.application.name).toBe("Chorale");
  });

  it("files a data/__proto__.json as an unknown table, not as Object.prototype", () => {
    const zip = zipSync({
      "structure.json": strToU8(structure),
      "data/__proto__.json": strToU8(JSON.stringify([{ _id: "r1", polluted: true }])),
    });
    const read = readLegacyExport(zip);
    expect(read).not.toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(read?.records ?? {})).toEqual(["__proto__"]);
    const { report } = convertLegacyApp(read!.structure, read!.records);
    expect(report.skipped.map((skip) => skip.kind)).toContain("unknown-table");
  });
});
