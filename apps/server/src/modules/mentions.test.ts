import { describe, expect, it } from "vitest";
import { mentionedUserIds, mentionsIn, mentionsToText, mentionToken } from "./mentions";

/**
 * A mention is stored text, so its parser is the boundary between what someone
 * typed and what the platform will treat as a link and a notification. Loose
 * matching, strict validation: a token that does not name a real-looking entity
 * stays literal text rather than becoming a broken link.
 */

const USER = "usr_01kym9wg83ewntrgwz5vhydrf1";
const ENTRY = "rec_01kym9wg83ewntrgwz5vhydrf2";
const TYPE = "typ_01kym9wg83ewntrgwz5vhydrf3";

describe("reading mentions out of a body", () => {
  it("finds a user and a record, in order", () => {
    const body = `ask @[Ada](user:${USER}) about @[Runbook](entry:${ENTRY}:${TYPE})`;
    expect(mentionsIn(body)).toEqual([
      { kind: "user", id: USER, label: "Ada" },
      { kind: "entry", id: ENTRY, typeId: TYPE, label: "Runbook" },
    ]);
  });

  it("requires a record mention to name its table", () => {
    // Since M61 a row id alone names nothing findable — the same reason a
    // record embed carries `data-embed-type`. A two-part entry token is not a
    // mention that needs repairing; it is one that cannot be resolved.
    expect(mentionsIn(`@[Runbook](entry:${ENTRY})`)).toEqual([]);
    expect(mentionsIn(`@[Runbook](entry:${ENTRY}:not-an-id)`)).toEqual([]);
  });

  it("leaves anything that is not a real target as plain text", () => {
    for (const body of [
      "@[Ada](user:nobody)",
      "@[Ada](ghost:usr_01kym9wg83ewntrgwz5vhydrf1)",
      "@[Ada]()",
      "@Ada",
      "email me @ home",
      `@[Ada](user:${USER}:extra)`,
    ]) {
      expect(mentionsIn(body), body).toEqual([]);
    }
  });

  it("does not let one token run past its own brackets", () => {
    // A body full of brackets should produce no matches rather than one
    // enormous one that swallows the text between them.
    expect(mentionsIn("@[a](b) [c](d) @[e](f)")).toEqual([]);
  });

  it("counts each mentioned person once, however often they appear", () => {
    const body = `@[Ada](user:${USER}) and again @[Ada L](user:${USER})`;
    expect(mentionedUserIds(body)).toEqual([USER]);
  });
});

describe("rendering a body without markup", () => {
  it("keeps the label and the @, and drops the target", () => {
    const body = `ask @[Ada](user:${USER}) about @[Runbook](entry:${ENTRY}:${TYPE})`;
    expect(mentionsToText(body)).toBe("ask @Ada about @Runbook");
  });

  it("round-trips a token it built itself", () => {
    const mention = { kind: "entry" as const, id: ENTRY, typeId: TYPE, label: "Q3 plan" };
    expect(mentionsIn(mentionToken(mention))).toEqual([mention]);
  });

  it("neutralises a bracket in the label rather than truncating the token", () => {
    // `]` would end the token early and turn the id into visible text.
    const token = mentionToken({ kind: "user", id: USER, label: "Ada ]evil](user:x)" });
    expect(mentionsIn(token)).toHaveLength(1);
    expect(mentionsIn(token)[0]?.id).toBe(USER);
  });
});
