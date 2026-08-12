import { describe, expect, it } from "vitest";
import { clearPresence, markPresent, placeOf, presentIn, presentInWorkspace } from "./presence";

/**
 * The one that would ship as a plausible-looking wrong number: a table's
 * place string is a prefix of every record place inside it, so a naive
 * prefix scan reports everyone reading any record as viewing the table.
 */

describe("presence places", () => {
  it("a viewer on a RECORD is not counted as a viewer of its table", async () => {
    const table = placeOf("wsp_1", "typ_1");
    const record = placeOf("wsp_1", "typ_1", "rec_1");
    await markPresent(record, "usr_reader");
    expect(await presentIn(record)).toEqual(["usr_reader"]);
    expect(await presentIn(table), "the table has nobody on it").toEqual([]);
    await clearPresence(record, "usr_reader");
  });

  it("collects everyone on one place, and forgets a viewer who leaves", async () => {
    const place = placeOf("wsp_1", "typ_2");
    await markPresent(place, "usr_a");
    await markPresent(place, "usr_b");
    expect((await presentIn(place)).sort()).toEqual(["usr_a", "usr_b"]);
    await clearPresence(place, "usr_a");
    expect(await presentIn(place)).toEqual(["usr_b"]);
    await clearPresence(place, "usr_b");
    expect(await presentIn(place)).toEqual([]);
  });

  it("a repeated heartbeat is one viewer, not several", async () => {
    const place = placeOf("wsp_1", "typ_3", "rec_3");
    await markPresent(place, "usr_c");
    await markPresent(place, "usr_c");
    await markPresent(place, "usr_c");
    expect(await presentIn(place)).toEqual(["usr_c"]);
    await clearPresence(place, "usr_c");
  });
});

describe("presence across a workspace (B47)", () => {
  it("lists every viewer with where they are, table or record", async () => {
    await markPresent(placeOf("wsp_a", "typ_4"), "usr_table");
    await markPresent(placeOf("wsp_a", "typ_4", "rec_4"), "usr_record");
    const viewers = await presentInWorkspace("wsp_a");
    expect(viewers.sort((a, b) => a.userId.localeCompare(b.userId))).toEqual([
      { typeId: "typ_4", entryId: "rec_4", userId: "usr_record" },
      { typeId: "typ_4", entryId: null, userId: "usr_table" },
    ]);
    await clearPresence(placeOf("wsp_a", "typ_4"), "usr_table");
    await clearPresence(placeOf("wsp_a", "typ_4", "rec_4"), "usr_record");
  });

  it("never reports another workspace's viewers", async () => {
    await markPresent(placeOf("wsp_b", "typ_5"), "usr_theirs");
    expect(await presentInWorkspace("wsp_c")).toEqual([]);
    await clearPresence(placeOf("wsp_b", "typ_5"), "usr_theirs");
  });
});
