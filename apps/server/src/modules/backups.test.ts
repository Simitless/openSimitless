import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { isoWeekOf, readSnapshotApp, referencedFiles, rotationDrop } from "./backups";

describe("isoWeekOf", () => {
  it("matches the ISO 8601 canonical examples", () => {
    expect(isoWeekOf(new Date("2020-12-31T12:00:00Z"))).toBe("2020-W53");
    expect(isoWeekOf(new Date("2021-01-01T12:00:00Z"))).toBe("2020-W53");
    expect(isoWeekOf(new Date("2021-01-04T12:00:00Z"))).toBe("2021-W01");
    expect(isoWeekOf(new Date("2019-12-30T12:00:00Z"))).toBe("2020-W01");
  });
});

describe("rotationDrop", () => {
  const backup = (id: string, iso: string) => ({ id, takenAt: new Date(iso) });
  // Two snapshots in each of ISO weeks W01, W02, W03 of 2021.
  const catalog = [
    backup("d1", "2021-01-04T03:40:00Z"),
    backup("d2", "2021-01-05T03:40:00Z"),
    backup("d3", "2021-01-11T03:40:00Z"),
    backup("d4", "2021-01-12T03:40:00Z"),
    backup("d5", "2021-01-18T03:40:00Z"),
    backup("d6", "2021-01-19T03:40:00Z"),
  ];

  it("keeps the newest N dailies plus the newest of each older week", () => {
    const drop = rotationDrop(catalog, 2, 2).map((entry) => entry.id);
    // Daily: d6, d5. Weekly: d4 (W02), d2 (W01).
    expect(drop.sort()).toEqual(["d1", "d3"]);
  });

  it("weekly count limits how many older weeks survive", () => {
    const drop = rotationDrop(catalog, 2, 1).map((entry) => entry.id);
    expect(drop.sort()).toEqual(["d1", "d2", "d3"]);
  });

  it("a generous policy drops nothing; order of input does not matter", () => {
    expect(rotationDrop([...catalog].reverse(), 10, 0)).toEqual([]);
  });

  it("without weeklies, only the newest N dailies survive", () => {
    const drop = rotationDrop(catalog, 3, 0).map((entry) => entry.id);
    expect(drop.sort()).toEqual(["d1", "d2", "d3"]);
  });
});

describe("referencedFiles", () => {
  it("collects local and S3-style upload urls, deduplicated, ignoring foreign urls", () => {
    const rows = [
      {
        data: {
          photo: { url: "/files/ws_1/cat.png", name: "cat.png" },
          attachments: [
            { url: "/api/workspaces/ws_1/files/report%20final.pdf" },
            { url: "https://example.com/external.png" },
          ],
          nested: { deep: { url: "/files/ws_1/cat.png" } },
          plain: "just text",
        },
      },
      { data: { other: { url: "/files/ws_OTHER/leak.png" } } },
    ];
    expect(referencedFiles("ws_1", rows)).toEqual(["cat.png", "report final.pdf"]);
  });
});

describe("readSnapshotApp", () => {
  it("finds one app's bundle in an archive, null when absent", () => {
    const bundle = { definition: { name: "T" }, entries: [] };
    const zip = zipSync({
      "manifest.json": strToU8("{}"),
      "apps/app_0000000000000000000000test.json": strToU8(JSON.stringify(bundle)),
    });
    expect(readSnapshotApp(zip, "app_0000000000000000000000test")).toEqual(bundle);
    expect(readSnapshotApp(zip, "app_0000000000000000000000none")).toBeNull();
  });
});
