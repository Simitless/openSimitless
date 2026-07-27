import { describe, expect, it } from "vitest";
import { newId } from "@simitless/core";
import { portalAccessOf, substituteMeTokens } from "./portalAccess";

const me = { id: "usr_x", email: "ada@example.com", name: "Ada" };
const fieldId = newId("type");

describe("portalAccessOf", () => {
  it("defaults to phase-1 behaviour (own rows, submissions on)", () => {
    expect(portalAccessOf(undefined)).toEqual({ mode: "own", filters: [], submit: true });
    expect(portalAccessOf({})).toEqual({ mode: "own", filters: [], submit: true });
    expect(portalAccessOf({ portal: true })).toEqual({ mode: "own", filters: [], submit: true });
  });

  it("reads a configured rule and strips unknown keys", () => {
    const access = portalAccessOf({
      portalAccess: {
        mode: "filter",
        filters: [{ fieldId, op: "eq", value: "{{me.email}}" }],
        submit: false,
        extra: "ignored",
      },
    });
    expect(access.mode).toBe("filter");
    expect(access.filters).toHaveLength(1);
    expect(access.submit).toBe(false);
  });

  it("falls back to own-rows on malformed config (never fails open)", () => {
    expect(portalAccessOf({ portalAccess: { mode: "everything" } }).mode).toBe("own");
    expect(portalAccessOf({ portalAccess: "yes" }).mode).toBe("own");
  });
});

describe("substituteMeTokens", () => {
  it("substitutes {{me.*}} in string values, including inside arrays", () => {
    const out = substituteMeTokens(
      [
        { fieldId, op: "eq", value: "{{me.email}}" },
        { fieldId, op: "contains", value: "{{me.name}} ({{me.id}})" },
        { fieldId, op: "between", value: ["{{me.id}}", "z"] },
        { fieldId, op: "eq", value: 42 },
      ],
      me,
    );
    expect(out[0]?.value).toBe("ada@example.com");
    expect(out[1]?.value).toBe("Ada (usr_x)");
    expect(out[2]?.value).toEqual(["usr_x", "z"]);
    expect(out[3]?.value).toBe(42);
  });

  it("does not mutate the input filters", () => {
    const input = [{ fieldId, op: "eq", value: "{{me.email}}" }];
    substituteMeTokens(input, me);
    expect(input[0]?.value).toBe("{{me.email}}");
  });
});
