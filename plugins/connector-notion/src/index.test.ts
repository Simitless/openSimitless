import { describe, expect, it } from "vitest";
import connectorNotion, { flattenNotionProperty, pageToRow } from "./index";

const notion = connectorNotion.connectors![0]!;

describe("@simitless/connector-notion", () => {
  it("declares itself", () => {
    expect(notion.kind).toBe("notion");
    expect(notion.configFields?.map((field) => field.key)).toEqual(["databaseId", "apiKey"]);
  });

  it("requires a database id and api key before fetching", async () => {
    await expect(notion.fetchRows({})).rejects.toThrow(/database id/);
    await expect(notion.fetchRows({ databaseId: "db1" })).rejects.toThrow(/integration token/);
  });
});

describe("flattenNotionProperty", () => {
  it("joins title/rich_text runs into plain text", () => {
    expect(
      flattenNotionProperty({
        type: "title",
        title: [{ plain_text: "Hello, " }, { plain_text: "world" }],
      }),
    ).toBe("Hello, world");
    expect(flattenNotionProperty({ type: "rich_text", rich_text: [] })).toBe("");
  });

  it("unwraps number and checkbox", () => {
    expect(flattenNotionProperty({ type: "number", number: 42 })).toBe(42);
    expect(flattenNotionProperty({ type: "number", number: null })).toBeNull();
    expect(flattenNotionProperty({ type: "checkbox", checkbox: true })).toBe(true);
  });

  it("takes select/status by name", () => {
    expect(flattenNotionProperty({ type: "select", select: { name: "Done" } })).toBe("Done");
    expect(flattenNotionProperty({ type: "select", select: null })).toBeNull();
    expect(flattenNotionProperty({ type: "status", status: { name: "In progress" } })).toBe(
      "In progress",
    );
  });

  it("joins multi_select names with a comma", () => {
    expect(
      flattenNotionProperty({
        type: "multi_select",
        multi_select: [{ name: "A" }, { name: "B" }],
      }),
    ).toBe("A, B");
  });

  it("formats date as a range only when there's an end", () => {
    expect(flattenNotionProperty({ type: "date", date: { start: "2026-01-01" } })).toBe(
      "2026-01-01",
    );
    expect(
      flattenNotionProperty({
        type: "date",
        date: { start: "2026-01-01", end: "2026-01-05" },
      }),
    ).toBe("2026-01-01..2026-01-05");
    expect(flattenNotionProperty({ type: "date", date: null })).toBeNull();
  });

  it("passes url/email/phone_number/timestamps through", () => {
    expect(flattenNotionProperty({ type: "url", url: "https://x.test" })).toBe("https://x.test");
    expect(flattenNotionProperty({ type: "email", email: null })).toBeNull();
  });

  it("joins people by name, falling back to id", () => {
    expect(
      flattenNotionProperty({
        type: "people",
        people: [{ name: "Ada", id: "u1" }, { id: "u2" }],
      }),
    ).toBe("Ada, u2");
  });

  it("joins files and relation ids", () => {
    expect(
      flattenNotionProperty({ type: "files", files: [{ name: "a.png" }, { name: "b.png" }] }),
    ).toBe("a.png, b.png");
    expect(
      flattenNotionProperty({ type: "relation", relation: [{ id: "r1" }, { id: "r2" }] }),
    ).toBe("r1, r2");
  });

  it("formats a prefixed unique_id, else the bare number", () => {
    expect(
      flattenNotionProperty({ type: "unique_id", unique_id: { prefix: "TASK", number: 7 } }),
    ).toBe("TASK-7");
    expect(flattenNotionProperty({ type: "unique_id", unique_id: { number: 7 } })).toBe(7);
  });

  it("resolves formula/rollup by their own inner type", () => {
    expect(flattenNotionProperty({ type: "formula", formula: { type: "number", number: 9 } })).toBe(
      9,
    );
    expect(
      flattenNotionProperty({ type: "formula", formula: { type: "string", string: "ok" } }),
    ).toBe("ok");
    expect(
      flattenNotionProperty({ type: "formula", formula: { type: "boolean", boolean: false } }),
    ).toBe(false);
    expect(flattenNotionProperty({ type: "rollup", rollup: { type: "array" } })).toBeNull();
  });

  it("returns null for an unhandled property type", () => {
    expect(flattenNotionProperty({ type: "some-future-type" })).toBeNull();
  });
});

describe("pageToRow", () => {
  it("keys the row by property name, plus the page id", () => {
    expect(
      pageToRow({
        id: "page1",
        properties: {
          Name: { type: "title", title: [{ plain_text: "Ada" }] },
          Done: { type: "checkbox", checkbox: true },
        },
      }),
    ).toEqual({ id: "page1", Name: "Ada", Done: true });
  });
});
