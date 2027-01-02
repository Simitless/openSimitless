import { describe, expect, it } from "vitest";
import { notionTwoWay, readProperty, textPieces, writeProperty } from "./twoWay";

const TYPES: Record<string, Record<string, unknown>> = {
  Name: { type: "title", title: {} },
  Notes: { type: "rich_text", rich_text: {} },
  Seats: { type: "number", number: {} },
  Stage: { type: "select", select: { options: [{ name: "New" }, { name: "Won" }] } },
  Topics: { type: "multi_select", multi_select: { options: [{ name: "A" }, { name: "B" }] } },
  When: { type: "date", date: {} },
  Companies: { type: "relation", relation: { data_source_id: "other" } },
  Made: { type: "created_time", created_time: {} },
};

/**
 * As Notion documents itself: it answers only for the columns asked for, cuts
 * a relation at twenty-five, and ends a long query without an error.
 */
function pretendNotion(options: { sources?: number; pageSize?: number; capped?: boolean } = {}) {
  const pages = new Map<string, Record<string, Record<string, unknown>>>();
  const types = { ...TYPES };
  const calls: { method: string; path: string; version?: string; body?: unknown }[] = [];
  let next = 1;
  const blank = (type: string) =>
    ["title", "rich_text", "multi_select", "relation"].includes(type) ? [] : null;
  const show = (id: string, asked: string[]) => ({
    object: "page",
    id,
    properties: Object.fromEntries(
      asked
        .filter((name) => types[name])
        .map((name) => {
          const type = String(types[name]?.type);
          const value = (pages.get(id)?.[name]?.[type] ?? blank(type)) as unknown;
          if (type !== "relation") return [name, { id: `${name}%3A`, type, [type]: value }];
          const all = value as unknown[];
          return [
            name,
            { id: `${name}%3A`, type, relation: all.slice(0, 25), has_more: all.length > 25 },
          ];
        }),
    ),
  });
  const plain = (properties: Record<string, Record<string, unknown>>) =>
    Object.fromEntries(
      Object.entries(properties).map(([name, value]) => {
        const type = Object.keys(value)[0] ?? "";
        const text = value[type] as { text?: { content: string } }[] | null;
        return [
          name,
          type === "title" || type === "rich_text"
            ? { [type]: (text ?? []).map((item) => ({ plain_text: item.text?.content })) }
            : value,
        ];
      }),
    );
  const answer = (method: string, url: URL, body: Record<string, unknown>): [number, unknown] => {
    const asked = url.searchParams.getAll("filter_properties");
    const [, , kind, id, part] = url.pathname.split("/");
    if (kind === "databases") {
      if (id !== "db") return [404, { object: "error", message: "Could not find database" }];
      const count = options.sources ?? 1;
      return [
        200,
        {
          data_sources: Array.from({ length: count }, (_, n) => ({ id: `ds${n}`, name: `S${n}` })),
        },
      ];
    }
    if (kind === "data_sources" && !part)
      return id?.startsWith("ds") ? [200, { id, properties: types }] : [404, { message: "none" }];
    if (kind === "data_sources") {
      const ids = [...pages.keys()];
      const from = Number(body.start_cursor ?? 0);
      const to = from + (options.pageSize ?? 100);
      return [
        200,
        {
          results: ids.slice(from, to).map((one) => show(one, asked)),
          has_more: to < ids.length,
          next_cursor: to < ids.length ? String(to) : null,
          ...(options.capped ? { request_status: { type: "incomplete" } } : {}),
        },
      ];
    }
    if (part === "properties") {
      const all = (pages.get(id ?? "")?.Companies?.relation ?? []) as unknown[];
      const from = Number(url.searchParams.get("start_cursor") ?? 0);
      const more = from + 20 < all.length;
      return [
        200,
        {
          results: all.slice(from, from + 20).map((relation) => ({ type: "relation", relation })),
          has_more: more,
          next_cursor: more ? String(from + 20) : null,
        },
      ];
    }
    if (method === "GET") return [200, show(id ?? "", asked)];
    const target = id ?? `p${next++}`;
    const sent = body.properties as Record<string, Record<string, unknown>>;
    pages.set(target, { ...pages.get(target), ...plain(sent) });
    // Nothing but the title, which is what a page is without asking.
    return [200, show(target, ["Name"])];
  };
  const twoWay = notionTwoWay(async (raw, init = {}) => {
    const url = new URL(String(raw));
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : {};
    calls.push({ method, path: url.pathname, version: init.headers?.["notion-version"], body });
    const [status, said] = answer(method, url, body);
    return {
      status,
      ok: status === 200,
      url: url.toString(),
      headers: new Headers(),
      text: JSON.stringify(said),
    };
  }, 0);
  return { twoWay, pages, types, calls };
}
const config = () => ({ databaseId: "db", apiKey: "key" });

describe("values", () => {
  const property = (name: string) => ({ name, ...TYPES[name] }) as never;

  it("writes each type as Notion takes it, and empties it as Notion does", () => {
    expect(writeProperty(property("Name"), "Ada")).toEqual({
      title: [{ type: "text", text: { content: "Ada" } }],
    });
    expect(writeProperty(property("Name"), null)).toEqual({ title: [] });
    expect(writeProperty(property("Seats"), null)).toEqual({ number: null });
    expect(writeProperty(property("Topics"), ["A", "B"])).toEqual({
      multi_select: [{ name: "A" }, { name: "B" }],
    });
    expect(writeProperty(property("Companies"), null)).toEqual({ relation: [] });
    expect(writeProperty(property("When"), null)).toEqual({ date: null });
  });

  it("adds no choice to somebody's list", () => {
    expect(() => writeProperty(property("Stage"), "Wonn")).toThrow(/"Wonn".*"Stage"/);
    expect(() => writeProperty(property("Topics"), ["A", "C"])).toThrow(/"C"/);
    expect(() => writeProperty(property("Seats"), "many")).toThrow(/number/);
  });

  it("cuts a long text between characters", () => {
    const text = `${"a".repeat(1999)}😀${"b".repeat(3000)}`;
    const pieces = textPieces(text);
    expect(pieces.join("")).toBe(text);
    expect(pieces[0]).toHaveLength(1999);
    expect(Math.max(...pieces.map((piece) => piece.length))).toBeLessThanOrEqual(2000);
  });

  it("reads a period as its start", () => {
    const date = { start: "2026-03-01", end: "2026-03-04" };
    expect(readProperty({ type: "date", date })).toBe("2026-03-01");
  });
});

describe("keeping Notion in step", () => {
  it("finds the table behind the database, and says what can be written", async () => {
    const { twoWay, calls } = pretendNotion();
    const run = config();
    const columns = await twoWay.columns?.(run);
    await twoWay.columns?.(run);
    expect(columns?.filter((column) => !column.writable).map((one) => one.name)).toEqual(["Made"]);
    expect(columns?.filter((column) => column.links).map((one) => one.name)).toEqual(["Companies"]);
    expect(calls.map((call) => call.path)).toEqual(["/v1/databases/db", "/v1/data_sources/ds0"]);
  });

  it("asks which one when a database holds several, and takes its id", async () => {
    const { twoWay } = pretendNotion({ sources: 2 });
    await expect(twoWay.columns?.(config())).rejects.toThrow(/S0, S1/);
    expect(await twoWay.columns?.({ ...config(), databaseId: "ds1" })).toHaveLength(8);
    await expect(twoWay.columns?.({ ...config(), databaseId: "no" })).rejects.toThrow(
      /find database/,
    );
  });

  it("reads every page, with all the links of each", async () => {
    const { twoWay, pages } = pretendNotion({ pageSize: 1 });
    const links = Array.from({ length: 45 }, (_, n) => ({ id: `c${n}` }));
    pages.set("p1", { Companies: { relation: links } });
    pages.set("p2", { Seats: { number: 3 } });
    expect(await twoWay.fetchRecords(config(), ["Seats", "Companies"])).toEqual([
      { id: "p1", values: { Seats: null, Companies: links.map((link) => link.id) } },
      { id: "p2", values: { Seats: 3, Companies: [] } },
    ]);
  });

  it("throws on a column that is gone and on an answer that is not whole", async () => {
    const gone = pretendNotion();
    gone.pages.set("p1", {});
    await expect(gone.twoWay.fetchRecords(config(), ["Old"])).rejects.toThrow(/"Old"/);
    await expect(
      pretendNotion({ capped: true }).twoWay.fetchRecords(config(), ["Name"]),
    ).rejects.toThrow(/too many/);
  });

  it("adds and changes, and answers with what is stored", async () => {
    const { twoWay, pages, calls } = pretendNotion();
    const run = config();
    expect(await twoWay.createRecord(run, { Name: "Ada", Stage: "New" })).toEqual({
      id: "p1",
      values: { Name: "Ada", Stage: "New" },
    });
    expect(calls.find((call) => call.method === "POST")).toMatchObject({
      version: "2026-12-01",
      body: { parent: { data_source_id: "ds0" } },
    });
    expect(await twoWay.updateRecord(run, "p1", { Stage: null, Companies: ["c1"] })).toEqual({
      id: "p1",
      values: { Stage: null, Companies: ["c1"] },
    });
    expect(pages.get("p1")?.Name).toEqual({ title: [{ plain_text: "Ada" }] });
  });

  it("moves the start of a period and leaves its end, where there can be one", async () => {
    const { twoWay, pages } = pretendNotion();
    const period = { start: "2026-03-01", end: "2026-03-04" };
    pages.set("p1", { When: { date: period } });
    await twoWay.updateRecord(config(), "p1", { When: "2026-03-02" });
    expect(pages.get("p1")?.When).toEqual({ date: { start: "2026-03-02", end: "2026-03-04" } });
    await twoWay.updateRecord(config(), "p1", { When: "2026-03-09" });
    expect(pages.get("p1")?.When).toEqual({ date: { start: "2026-03-09" } });
  });
});
