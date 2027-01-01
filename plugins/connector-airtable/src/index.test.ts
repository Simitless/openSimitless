import { describe, expect, it } from "vitest";
import connectorAirtable, {
  airtableError,
  airtableListUrl,
  airtableTwoWay,
  recordsToRows,
} from "./index";

const airtable = connectorAirtable.connectors![0]!;

describe("@simitless/connector-airtable", () => {
  it("declares itself", () => {
    expect(airtable.kind).toBe("airtable");
    expect(airtable.configFields?.map((field) => field.key)).toEqual(["baseId", "table", "apiKey"]);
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

describe("writing to Airtable", () => {
  const config = { baseId: "appX", table: "People & co", apiKey: "pat" };
  type Call = { url: string; method?: string; body?: string; headers?: Record<string, string> };

  /** A service that answers what the test says, and remembers what it was asked. */
  function serving(...answers: { status?: number; body: unknown }[]) {
    const calls: Call[] = [];
    const service = airtableTwoWay(async (url, init = {}) => {
      calls.push({ url: String(url), ...init });
      const { status = 200, body } = answers[calls.length - 1] ?? answers[0]!;
      return {
        status,
        ok: status < 300,
        url: String(url),
        headers: new Headers(),
        text: JSON.stringify(body),
      };
    }, 0);
    return { service, calls };
  }

  it("reads every page, asking for the columns it needs", async () => {
    const { service, calls } = serving(
      { body: { records: [{ id: "rec1", fields: { Name: "Ada" } }], offset: "next" } },
      { body: { records: [{ id: "rec2", fields: {} }] } },
    );
    expect(await service.fetchRecords(config, ["Name", "E-mail"])).toEqual([
      { id: "rec1", values: { Name: "Ada" } },
      { id: "rec2", values: {} },
    ]);
    const second = new URL(calls[1]?.url ?? "");
    expect(second.searchParams.get("offset")).toBe("next");
    expect(second.searchParams.getAll("fields[]")).toEqual(["Name", "E-mail"]);
  });

  it("throws rather than answer with part of a table", async () => {
    const { service } = serving({ body: { records: [], offset: "always more" } });
    await expect(service.fetchRecords(config, ["Name"])).rejects.toThrow(/too many/);
  });

  it("changes only the columns it is given", async () => {
    const { service, calls } = serving({ body: { id: "rec1", fields: { Name: "Ada" } } });
    await service.updateRecord(config, "rec1", { Name: "Ada", Phone: null });
    expect(calls[0]).toMatchObject({
      method: "PATCH",
      url: "https://api.airtable.com/v0/appX/People%20%26%20co/rec1",
      body: JSON.stringify({ fields: { Name: "Ada", Phone: null } }),
      headers: { authorization: "Bearer pat", "content-type": "application/json" },
    });
  });

  it("says what Airtable said", async () => {
    const { service } = serving({
      status: 422,
      body: { error: { type: "INVALID_VALUE_FOR_COLUMN", message: "Age wants a number" } },
    });
    await expect(service.createRecord(config, { Age: "x" })).rejects.toThrow(
      "Airtable: Age wants a number",
    );
    expect(airtableError(404, '{"error":"NOT_FOUND"}')).toBe("Airtable: NOT_FOUND");
    expect(airtableError(502, "<html>")).toBe("Airtable returned HTTP 502");
  });
});
