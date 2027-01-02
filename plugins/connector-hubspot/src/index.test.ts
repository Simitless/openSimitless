import { describe, expect, it } from "vitest";
import hubspotPlugin, { hubspotConnector, hubspotError, readValue, writeValue } from "./index";

const PROPERTIES = [
  { name: "email", label: "Email", type: "string", fieldType: "text" },
  { name: "firstname", label: "First name", type: "string", fieldType: "text" },
  { name: "seats", label: "Seats", type: "number", fieldType: "number" },
  { name: "vip", label: "VIP", type: "bool", fieldType: "booleancheckbox" },
  { name: "roles", label: "Roles", type: "enumeration", fieldType: "checkbox" },
  {
    name: "createdate",
    label: "Create date",
    type: "datetime",
    fieldType: "date",
    modificationMetadata: { readOnlyValue: true },
  },
  { name: "score", label: "Score", type: "number", fieldType: "number", calculated: true },
];

/**
 * As HubSpot documents itself: values are text, one that is empty is `null`,
 * and a property it does not know is left out without a word.
 */
function pretendHubSpot(options: { terse?: boolean; pageSize?: number; linkError?: object } = {}) {
  const contacts = new Map<string, Record<string, string>>();
  const links = new Map<string, Set<string>>();
  const properties = [...PROPERTIES];
  const calls: { method: string; path: string; body?: unknown; auth?: string }[] = [];
  let next = 1;
  const show = (id: string, names: string[]) => ({
    id,
    properties: Object.fromEntries(
      names
        .filter((name) => properties.some((property) => property.name === name))
        .map((name) => [name, contacts.get(id)?.[name] || null]),
    ),
    archived: false,
  });
  const answer = (path: string, search: URLSearchParams, method: string, body: unknown) => {
    if (path === "/crm/properties/2026-09/contacts") return { results: properties };
    if (path.endsWith("/batch/read")) {
      const { inputs } = body as { inputs: { id: string; after?: string }[] };
      const linked = inputs.map(({ id, after }) => ({
        id,
        all: [...(links.get(id) ?? [])],
        from: Number(after ?? 0),
      }));
      return {
        status: "COMPLETE",
        // Two to a page.
        results: linked
          .filter(({ all }) => all.length > 0)
          .map(({ id, all, from }) => ({
            from: { id },
            to: all.slice(from, from + 2).map((other) => ({ toObjectId: Number(other) })),
            ...(all.length > from + 2 ? { paging: { next: { after: String(from + 2) } } } : {}),
          })),
        ...(options.linkError ? { numErrors: 1, errors: [options.linkError] } : {}),
      };
    }
    const id = path.split("/")[5];
    if (id && path.includes("/associations/")) {
      const other = path.split("/").at(-1) ?? "";
      const mine = links.get(id) ?? new Set();
      if (method === "DELETE") mine.delete(other);
      else mine.add(other);
      links.set(id, mine);
      return undefined;
    }
    const wanted = (search.get("properties") ?? "").split(",");
    if (method === "GET" && id) return show(id, wanted);
    if (method === "GET") {
      const ids = [...contacts.keys()];
      const from = search.get("after") ? ids.indexOf(search.get("after") ?? "") : 0;
      const size = options.pageSize ?? 100;
      const after = ids[from + size];
      return {
        results: ids.slice(from, from + size).map((one) => show(one, wanted)),
        ...(after ? { paging: { next: { after } } } : {}),
      };
    }
    const sent = (body as { properties: Record<string, string> }).properties;
    const target = id ?? String(next++);
    contacts.set(target, { ...contacts.get(target), ...sent });
    return show(target, options.terse ? [] : Object.keys(sent));
  };
  const connector = hubspotConnector(async (raw, init = {}) => {
    const url = new URL(String(raw));
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: url.pathname, body, auth: init.headers?.authorization });
    return {
      status: 200,
      ok: true,
      url: url.toString(),
      headers: new Headers(),
      text: JSON.stringify(answer(url.pathname, url.searchParams, method, body)) ?? "",
    };
  }, 0);
  return { connector, twoWay: connector.twoWay!, contacts, links, properties, calls };
}
const config = () => ({ objectType: "contacts", apiKey: "key" });

describe("values", () => {
  const property = (name: string) => PROPERTIES.find((one) => one.name === name)!;

  it("reads text as what the property is", () => {
    expect(readValue(property("seats"), "12.50")).toBe(12.5);
    expect(readValue(property("vip"), "false")).toBe(false);
    expect(readValue(property("roles"), ";BUDGET_HOLDER;END_USER")).toEqual([
      "BUDGET_HOLDER",
      "END_USER",
    ]);
    expect(readValue(property("firstname"), "007")).toBe("007");
    expect(readValue(property("firstname"), "")).toBeNull();
  });

  it("writes as HubSpot takes it, with empty text to clear", () => {
    expect([null, true, 12.5, ["A", "B"], []].map(writeValue)).toEqual([
      "",
      "true",
      "12.5",
      "A;B",
      "",
    ]);
  });
});

describe("keeping HubSpot in step", () => {
  it("reads every page, and the definitions once", async () => {
    const { twoWay, contacts, calls } = pretendHubSpot({ pageSize: 2 });
    for (const id of ["11", "12", "13"]) contacts.set(id, { email: `${id}@x.org`, seats: "3" });
    const run = config();
    await twoWay.columns?.(run);
    expect(await twoWay.fetchRecords(run, ["email", "seats", "vip"])).toEqual(
      ["11", "12", "13"].map((id) => ({
        id,
        values: { email: `${id}@x.org`, seats: 3, vip: null },
      })),
    );
    expect(calls.map((call) => call.path)).toEqual([
      "/crm/properties/2026-09/contacts",
      "/crm/objects/2026-09/contacts",
      "/crm/objects/2026-09/contacts",
    ]);
    expect(calls[0]?.auth).toBe("Bearer key");
  });

  it("never reads a property that is gone as an empty one", async () => {
    const { twoWay, contacts, properties } = pretendHubSpot();
    contacts.set("1", { email: "a@x.org", seats: "3" });
    properties.splice(2, 1);
    await expect(twoWay.fetchRecords(config(), ["email", "seats"])).rejects.toThrow(/"seats"/);
  });

  it("throws rather than answer with part of the records", async () => {
    const { twoWay, contacts } = pretendHubSpot({ pageSize: 1 });
    for (let id = 1; id <= 201; id++) contacts.set(String(id), { email: `${id}@x.org` });
    await expect(twoWay.fetchRecords(config(), ["email"])).rejects.toThrow(/too many/);
  });

  it("says which columns can be written", async () => {
    const columns = await pretendHubSpot().twoWay.columns?.(config());
    expect(columns?.filter((column) => !column.writable).map((column) => column.name)).toEqual([
      "createdate",
      "score",
    ]);
  });

  it.each([false, true])(
    "adds and changes, whatever the answer holds (terse: %s)",
    async (terse) => {
      const { twoWay, contacts, calls } = pretendHubSpot({ terse });
      const run = config();
      expect(await twoWay.createRecord(run, { email: "a@x.org", seats: 4, vip: true })).toEqual({
        id: "1",
        values: { email: "a@x.org", seats: 4, vip: true },
      });
      expect(calls[0]).toMatchObject({ method: "POST", body: { associations: [] } });
      expect(await twoWay.updateRecord(run, "1", { seats: null, roles: ["A", "B"] })).toEqual({
        id: "1",
        values: { seats: null, roles: ["A", "B"] },
      });
      expect(contacts.get("1")).toEqual({ email: "a@x.org", seats: "", vip: "true", roles: "A;B" });
    },
  );
});

describe("links to other records", () => {
  const column = "associations.companies";

  it("offers every standard object but its own", async () => {
    const columns = await pretendHubSpot().twoWay.columns?.(config());
    expect(columns?.filter((one) => one.links).map((one) => one.links?.objectType)).toEqual([
      "companies",
      "deals",
      "tickets",
    ]);
  });

  it("reads all of them, and none where there are none", async () => {
    const { twoWay, contacts, links } = pretendHubSpot();
    contacts.set("1", { email: "a@x.org" });
    contacts.set("2", { email: "b@x.org" });
    links.set("1", new Set(["7", "8", "9"]));
    const records = await twoWay.fetchRecords(config(), ["email", column]);
    expect(records.map((record) => record.values[column])).toEqual([["7", "8", "9"], []]);
  });

  it("stops on an error that is not about having none", async () => {
    const none = { message: "none", subCategory: "crm.associations.NO_ASSOCIATIONS_FOUND" };
    for (const [linkError, works] of [
      [none, true],
      [{ message: "You may not read companies" }, false],
    ] as const) {
      const { twoWay, contacts } = pretendHubSpot({ linkError });
      contacts.set("1", { email: "a@x.org" });
      const read = twoWay.fetchRecords(config(), ["email", column]);
      if (works) expect((await read)[0]?.values[column]).toEqual([]);
      else await expect(read).rejects.toThrow(/may not read companies/);
    }
  });

  it("writes only what is different, and leaves the properties alone", async () => {
    const { twoWay, contacts, links, calls } = pretendHubSpot();
    const made = await twoWay.createRecord(config(), { email: "a@x.org", [column]: ["7", "8"] });
    expect(made).toEqual({ id: "1", values: { email: "a@x.org", [column]: ["7", "8"] } });
    expect(contacts.get("1")).toEqual({ email: "a@x.org" });
    calls.length = 0;
    await twoWay.updateRecord(config(), "1", { [column]: ["8", "9"] });
    expect([...(links.get("1") ?? [])]).toEqual(["8", "9"]);
    expect(calls.slice(1).map((call) => `${call.method} ${call.path}`)).toEqual([
      "PUT /crm/objects/2026-09/contacts/1/associations/default/companies/9",
      "DELETE /crm/objects/2026-09/contacts/1/associations/companies/7",
    ]);
    await twoWay.updateRecord(config(), "1", { [column]: null });
    expect(links.get("1")?.size).toBe(0);
  });
});

describe("bringing rows in", () => {
  it("asks for the properties the table's fields are named after", async () => {
    const { connector, contacts } = pretendHubSpot();
    contacts.set("1", { email: "a@x.org", firstname: "Ada" });
    expect(await connector.fetchRows(config(), ["EMAIL", "First name", "Notes"])).toEqual([
      { EMAIL: "a@x.org", "First name": "Ada" },
    ]);
    await expect(connector.fetchRows(config(), ["Notes"])).rejects.toThrow(/named after/);
  });
});

describe("refusals", () => {
  it("needs an object type and a key", async () => {
    const connector = hubspotPlugin.connectors![0]!;
    await expect(connector.fetchRows({}, ["Email"])).rejects.toThrow(/object type/);
    await expect(connector.fetchRows({ objectType: "contacts" }, ["Email"])).rejects.toThrow(
      /service key/,
    );
  });

  it("says what HubSpot said", () => {
    expect(hubspotError(400, '{"message":"Email address x is invalid"}')).toBe(
      "HubSpot: Email address x is invalid",
    );
    expect(hubspotError(429, '{"policyName":"DAILY"}')).toMatch(/today/);
    expect(hubspotError(429, "{}")).toMatch(/slow down/);
    expect(hubspotError(502, "<html>")).toBe("HubSpot returned HTTP 502");
  });
});
