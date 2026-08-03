import { describe, expect, it } from "vitest";
import connectorAirtable, { airtableListUrl, recordsToRows } from "./index";

const airtable = connectorAirtable.connectors![0]!;

describe("@simitless/connector-airtable", () => {
  it("declares itself", () => {
    expect(airtable.kind).toBe("airtable");
    expect(airtable.configFields?.map((field) => field.key)).toEqual([
      "baseId",
      "table",
      "apiKey",
    ]);
  });

  it("requires a base id, table and api key before fetching", async () => {
    await expect(airtable.fetchRows({})).rejects.toThrow(/base id/);
    await expect(airtable.fetchRows({ baseId: "appXYZ" })).rejects.toThrow(/table/);
    await expect(airtable.fetchRows({ baseId: "appXYZ", table: "Tasks" })).rejects.toThrow(
      /access token/,
    );
  });
});

describe("recordsToRows", () => {
  it("flattens each record's fields alongside its id", () => {
    expect(
      recordsToRows([
        { id: "rec1", fields: { Name: "Ada", Age: 30 } },
        { id: "rec2", fields: { Name: "Grace" } },
      ]),
    ).toEqual([
      { id: "rec1", Name: "Ada", Age: 30 },
      { id: "rec2", Name: "Grace" },
    ]);
  });

  it("returns an empty array for no records", () => {
    expect(recordsToRows([])).toEqual([]);
  });
});

describe("airtableListUrl", () => {
  it("builds the base list URL with no offset", () => {
    expect(airtableListUrl("appXYZ", "Tasks")).toBe("https://api.airtable.com/v0/appXYZ/Tasks");
  });

  it("URL-encodes the base id and table name", () => {
    expect(airtableListUrl("appXYZ", "My Tasks")).toBe(
      "https://api.airtable.com/v0/appXYZ/My%20Tasks",
    );
  });

  it("appends the offset param for later pages", () => {
    expect(airtableListUrl("appXYZ", "Tasks", "itrAbc123")).toBe(
      "https://api.airtable.com/v0/appXYZ/Tasks?offset=itrAbc123",
    );
  });
});
