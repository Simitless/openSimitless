import type { StoredData } from "@simitless/core";
import { describe, expect, it } from "vitest";
import { referencesInComment, referencesInData } from "./entryLinks";

/**
 * A backlink is only as good as what it was read out of, and both readers here
 * run over text somebody else wrote — a stored body that survived an export and
 * a re-import, or a comment typed by a colleague. The claims worth pinning are
 * about what counts as pointing at something, and what does not.
 */

const REC = "rec_01kym9wg83ewntrgwz5vhydrf1";
const OTHER = "rec_01kym9wg83ewntrgwz5vhydrf2";
const TYP = "typ_01kym9wg83ewntrgwz5vhydrf3";
const TYP_2 = "typ_01kym9wg83ewntrgwz5vhydrf4";
const USER = "usr_01kym9wg83ewntrgwz5vhydrf5";

/**
 * Stored data is branded so only `toStorage` can mint it — which is the point
 * of the brand, and why a test about the *shape* of the values rather than the
 * encoding casts instead of round-tripping through a field list it does not
 * otherwise need.
 */
const stored = (data: Record<string, unknown>) => data as unknown as StoredData;

const recordEmbed = (id: string, typeId: string) =>
  `<div data-embed="record" data-embed-id="${id}" data-embed-type="${typeId}"></div>`;

describe("what a body points at", () => {
  it("finds a record embed in a richtext value", () => {
    const data = stored({ f1: `<p>See this</p>${recordEmbed(REC, TYP)}` });
    expect(referencesInData(data)).toEqual([{ entryId: REC, typeId: TYP }]);
  });

  it("counts a record once however often the body embeds it", () => {
    // "Linked from" is a list of pages. The same page three times is a worse
    // answer than the same page once.
    const body = recordEmbed(REC, TYP) + recordEmbed(REC, TYP) + recordEmbed(OTHER, TYP_2);
    expect(referencesInData(stored({ f1: body }))).toEqual([
      { entryId: REC, typeId: TYP },
      { entryId: OTHER, typeId: TYP_2 },
    ]);
  });

  it("ignores the embed kinds that are not records", () => {
    // A page embedding a table points at a *type*, which is not a record and
    // has no backlink panel to appear in.
    const body = `<div data-embed="table" data-embed-id="${TYP}"></div>`;
    expect(referencesInData(stored({ f1: body }))).toEqual([]);
  });

  it("refuses a record embed that does not name its table", () => {
    // Since M61 a row id alone names nothing findable, so this is not a
    // reference to repair — it is one that cannot be resolved.
    const body = `<div data-embed="record" data-embed-id="${REC}"></div>`;
    expect(referencesInData(stored({ f1: body }))).toEqual([]);
  });

  it("refuses an id that is not structurally an id", () => {
    expect(referencesInData(stored({ f1: recordEmbed("rec_nope", TYP) }))).toEqual([]);
    expect(referencesInData(stored({ f1: recordEmbed(REC, "../../etc") }))).toEqual([]);
  });

  it("looks inside nested values, because a sub-table row holds prose too", () => {
    const data = stored({ f1: [{ f2: recordEmbed(REC, TYP) }] });
    expect(referencesInData(data)).toEqual([{ entryId: REC, typeId: TYP }]);
  });

  it("finds nothing in a record with no prose at all", () => {
    expect(referencesInData(stored({ f1: "Widget", f2: 12, f3: null, f4: true }))).toEqual([]);
  });

  it("is not fooled by text that merely mentions the id", () => {
    // A record whose *text* says "see rec_01…" is a note, not a link. Only the
    // markup the editor writes counts, which is what keeps a backlink list from
    // filling up with prose that happens to quote an id.
    expect(referencesInData(stored({ f1: `see ${REC} in the other table` }))).toEqual([]);
  });
});

describe("what a comment points at", () => {
  it("finds a record mention", () => {
    expect(referencesInComment(`fixed in @[Runbook](entry:${REC}:${TYP})`)).toEqual([
      { entryId: REC, typeId: TYP },
    ]);
  });

  it("does not treat a person as a place", () => {
    // Mentioning somebody notifies them; it does not link the record to them.
    expect(referencesInComment(`ask @[Ada](user:${USER})`)).toEqual([]);
  });

  it("counts a record once however often the comment names it", () => {
    const body = `@[A](entry:${REC}:${TYP}) and @[A again](entry:${REC}:${TYP})`;
    expect(referencesInComment(body)).toEqual([{ entryId: REC, typeId: TYP }]);
  });
});
