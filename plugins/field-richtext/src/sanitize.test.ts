import { describe, expect, it } from "vitest";
import { sanitize } from "./index";

/**
 * M60 P2 — the sanitiser is the only door writes come through.
 *
 * These cases are written from the attacker's side rather than the editor's:
 * every one of them is HTML that our own TipTap node would never produce, sent
 * straight to `PATCH /entries` by an API client. What the editor emits is
 * covered by the round-trip case at the end; what everything *else* emits is
 * what the rest of this file is for.
 */

const ID = "typ_01j0000000000000000000000a";

describe("an embed survives, exactly as written", () => {
  it("keeps a well-formed one", () => {
    const html = `<p>Before</p><div data-embed="table" data-embed-id="${ID}"></div>`;
    expect(sanitize(html)).toBe(html);
  });

  it("round-trips every kind", () => {
    for (const kind of ["table", "perspective", "dashboard"]) {
      const html = `<div data-embed="${kind}" data-embed-id="${ID}"></div>`;
      expect(sanitize(html)).toBe(html);
    }
  });

  it("drops a kind this build does not render", () => {
    // `record` and `page` are in the roadmap's embed table but not in this
    // build. Accepting them here would store nodes that render as holes.
    for (const kind of ["record", "page"]) {
      expect(sanitize(`<div data-embed="${kind}" data-embed-id="${ID}"></div>`)).toBe("");
    }
  });
});

describe("anything that is not one is removed, not repaired", () => {
  it("drops an unknown kind", () => {
    // "Unknown" here includes tomorrow's kinds: a document written against a
    // newer build must not leave a node this build cannot render.
    expect(sanitize(`<div data-embed="workflow" data-embed-id="${ID}"></div>`)).toBe("");
  });

  it("drops an id that is not an id", () => {
    for (const id of ["", "../../etc/passwd", "typ_short", "<script>", "typ_" + "z".repeat(26)]) {
      expect(sanitize(`<div data-embed="table" data-embed-id="${id}"></div>`)).toBe("");
    }
  });

  it("drops a div carrying only one of the two attributes", () => {
    expect(sanitize(`<div data-embed="table"></div>`)).toBe("");
    expect(sanitize(`<div data-embed-id="${ID}"></div>`)).toBe("");
  });

  it("strips everything else the div arrived with", () => {
    // The stored node's entire meaning must be the pair of values — a style
    // or a class riding along is markup the page author did not intend and
    // the renderer would have to defend against.
    const html = `<div data-embed="table" data-embed-id="${ID}" style="position:fixed" class="p-4" onclick="steal()"></div>`;
    expect(sanitize(html)).toBe(`<div data-embed="table" data-embed-id="${ID}"></div>`);
  });

  it("does not let the embed div become a general-purpose div", () => {
    // Allowing `div` in the tag list is what makes embeds possible; this
    // pins that it bought nothing else. The text survives (as it did before
    // embeds existed — a pasted document should not lose its words), but the
    // element does not.
    expect(sanitize("<div>plain</div>")).toBe("plain");
    expect(sanitize(`<div style="position:fixed;inset:0">overlay</div>`)).toBe("overlay");
  });
});

describe("the pre-existing rules still hold", () => {
  it("still removes scripts", () => {
    expect(sanitize("<p>hi</p><script>alert(1)</script>")).toBe("<p>hi</p>");
  });

  it("still refuses a javascript: link", () => {
    expect(sanitize(`<a href="javascript:alert(1)">x</a>`)).toBe("<a>x</a>");
  });
});

/**
 * M60 P3 — record embeds carry a third attribute, and it is not optional.
 *
 * Since M61 every type owns its own table, so a row id alone names nothing
 * findable. A record embed without a resolvable table is not a repairable
 * embed but an unanswerable one, and the sanitiser drops it like any other
 * shape it does not understand.
 */
describe("record embeds (M60 P3)", () => {
  const div = (attrs: string) => `<div ${attrs}></div>`;

  it("keeps a record embed that names its table", () => {
    const html = div(
      'data-embed="record" data-embed-id="ent_01j0000000000000000000000b" data-embed-type="typ_01j0000000000000000000000c"',
    );
    expect(sanitize(html)).toBe(html);
  });

  it("drops a record embed with no table", () => {
    // Nothing could resolve it, and keeping it would leave a hole a reader
    // would take for a broken embed rather than a malformed one.
    expect(
      sanitize(div('data-embed="record" data-embed-id="ent_01j0000000000000000000000b"')),
    ).toBe("");
  });

  it("drops a record embed whose table is not an id", () => {
    for (const typeId of ["", "../etc", "typ 01", "<script>"]) {
      const html = div(
        `data-embed="record" data-embed-id="ent_01j0000000000000000000000b" data-embed-type="${typeId}"`,
      );
      expect(sanitize(html), `${typeId} must not survive`).toBe("");
    }
  });

  it("strips the table attribute from kinds that do not use it", () => {
    // An attribute nothing reads is one that will eventually disagree with
    // the id beside it, so it does not survive on the other kinds.
    const html = div(
      'data-embed="table" data-embed-id="typ_01j0000000000000000000000a" data-embed-type="typ_01j0000000000000000000000d"',
    );
    expect(sanitize(html)).toBe(
      div('data-embed="table" data-embed-id="typ_01j0000000000000000000000a"'),
    );
  });
});
