import { safeFetch } from "@simitless/connector-http";
import type { RemoteRecord, TwoWayConnector } from "@simitless/plugin-sdk";
import { flattenNotionProperty } from "./values";

/**
 * Notion kept in step (B177).
 *
 * A version of its own, later than the one rows are brought in with: what is
 * called a data source here, and holds the columns, was part of the database
 * before. That one still answers, and changing it would change what people
 * already receive.
 */
const VERSION = "2026-12-01";
const HOST = "https://api.notion.com/v1";
/** Notion stops a query at ten thousand pages, and says so. */
const MAX_PAGES = 101;
/** Three requests a second is what an integration may make. */
const PAUSE_MS = 340;
/** Of one piece of text, and pieces or links in one value. */
const MAX_TEXT = 2000;
const MAX_ITEMS = 100;
/** Past this many mentions a text comes cut short; past this many links a relation does. */
const CUT_AT = 25;

const WRITABLE = new Set([
  "title",
  "rich_text",
  "number",
  "select",
  "multi_select",
  "status",
  "date",
  "checkbox",
  "url",
  "email",
  "phone_number",
  "relation",
]);

type Config = Record<string, unknown>;
type Fetch = typeof safeFetch;
type Value = { id?: string; type: string; has_more?: boolean } & Record<string, unknown>;

interface Property {
  name: string;
  type: string;
  [type: string]: unknown;
}

interface Page {
  id: string;
  properties: Record<string, Value>;
}

interface Source {
  id: string;
  properties: Map<string, Property>;
}

class NotionError extends Error {
  constructor(
    readonly status: number,
    text: string,
  ) {
    let message = "";
    try {
      const body = JSON.parse(text) as { message?: unknown };
      if (typeof body.message === "string") message = body.message;
    } catch {
      // Not JSON: the status is all there is.
    }
    super(
      status === 429
        ? "Notion asks to slow down; try again in a minute"
        : message
          ? `Notion: ${message}`
          : `Notion returned HTTP ${status}`,
    );
  }
}

/** Text in the pieces Notion takes, none of them ending in half a character. */
export function textPieces(text: string): string[] {
  const pieces: string[] = [];
  for (let start = 0; start < text.length; ) {
    let end = Math.min(start + MAX_TEXT, text.length);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--;
    pieces.push(text.slice(start, end));
    start = end;
  }
  return pieces;
}

const isBlank = (value: unknown) => value === null || value === undefined || value === "";
const listOf = (value: unknown) =>
  isBlank(value) ? [] : (Array.isArray(value) ? value : [value]).map(String);

/** A value as Notion takes it for a property of this type. Throws on one it would take wrongly. */
export function writeProperty(property: Property, value: unknown): Record<string, unknown> {
  const { name, type } = property;
  const few = <T>(items: T[]) => {
    if (items.length > MAX_ITEMS) throw new Error(`"${name}" is more than Notion takes at once`);
    return items;
  };
  // Notion adds a choice it does not know to the list of them, for a select
  // and not for a status. A misspelling here is not to become a choice there.
  const choice = (chosen: string) => {
    const { options } = (property[type] ?? {}) as { options?: { name: string }[] };
    if (options?.some((option) => option.name === chosen)) return { name: chosen };
    throw new Error(`"${chosen}" is not one of the choices of "${name}" in Notion`);
  };
  switch (type) {
    case "title":
    case "rich_text":
      return {
        [type]: few(textPieces(isBlank(value) ? "" : listOf(value).join(", "))).map((content) => ({
          type: "text",
          text: { content },
        })),
      };
    case "number": {
      const number = isBlank(value) ? null : Number(value);
      if (Number.isNaN(number)) throw new Error(`"${name}" takes a number in Notion`);
      return { number };
    }
    case "checkbox":
      return { checkbox: value === true };
    case "select":
    case "status":
      return { [type]: isBlank(value) ? null : choice(String(value)) };
    case "multi_select":
      return { multi_select: few(listOf(value).map(choice)) };
    case "relation":
      return { relation: few(listOf(value).map((id) => ({ id }))) };
    case "date":
      return { date: isBlank(value) ? null : { start: String(value) } };
    default:
      return { [type]: isBlank(value) ? null : String(value) };
  }
}

/** A value as the host compares it: lists as lists, and a period as the day it starts. */
export function readProperty(value: Value): unknown {
  if (value.type === "multi_select")
    return ((value.multi_select ?? []) as { name: string }[]).map((option) => option.name);
  if (value.type === "relation")
    return ((value.relation ?? []) as { id: string }[]).map((page) => page.id);
  if (value.type === "date") return (value.date as { start?: string } | null)?.start ?? null;
  const flat = flattenNotionProperty(value);
  return flat === "" ? null : flat;
}

/** `fetch` and the pause are given so that a test needs neither the network nor the wait. */
export function notionTwoWay(fetch: Fetch = safeFetch, pauseMs = PAUSE_MS): TwoWayConnector {
  async function call(
    config: Config,
    path: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<unknown> {
    const apiKey = String(config.apiKey ?? "").trim();
    if (!apiKey) throw new Error("an integration token is required");
    const response = await fetch(`${HOST}${path}`, {
      method: init.method ?? "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${apiKey}`,
        "notion-version": VERSION,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    if (!response.ok) throw new NotionError(response.status, response.text);
    return JSON.parse(response.text);
  }

  /**
   * The table of columns and pages behind the id. A database holds one or
   * several; with several the maker has to say which, by giving its own id in
   * the database's place.
   */
  async function findSource(config: Config): Promise<Source> {
    const given = encodeURIComponent(String(config.databaseId ?? "").trim());
    if (!given) throw new Error("a database id is required");
    let id = given;
    try {
      const database = (await call(config, `/databases/${given}`)) as {
        data_sources?: { id: string; name?: string }[];
      };
      const [only, ...others] = database.data_sources ?? [];
      if (!only) throw new Error("unexpected Notion response shape");
      if (others.length > 0)
        throw new Error(
          `this database holds several data sources (${[only, ...others].map((one) => one.name || one.id).join(", ")}); give the ID of one of them in place of the database's`,
        );
      id = encodeURIComponent(only.id);
    } catch (error) {
      // No such database: it may be a data source's own id.
      if (!(error instanceof NotionError && (error.status === 404 || error.status === 400)))
        throw error;
      const source = await call(config, `/data_sources/${given}`).catch((second: unknown) => {
        throw second instanceof NotionError && second.status === 404 ? error : second;
      });
      return toSource(source);
    }
    return toSource(await call(config, `/data_sources/${id}`));
  }
  function toSource(answer: unknown): Source {
    const { id, properties } = answer as { id?: unknown; properties?: Record<string, Property> };
    if (typeof id !== "string" || !properties) throw new Error("unexpected Notion response shape");
    return { id, properties: new Map(Object.entries(properties)) };
  }

  // One reading of the columns a run: the host hands the same config object
  // to every call of one, and nothing outlives it.
  const known = new WeakMap<Config, Promise<Source>>();
  function sourceOf(config: Config): Promise<Source> {
    let read = known.get(config);
    if (!read) {
      read = findSource(config);
      known.set(config, read);
    }
    return read;
  }

  const only = (columns: string[]) =>
    new URLSearchParams(
      columns.map((column): [string, string] => ["filter_properties", column]),
    ).toString();

  /** The whole of a value an answer cut short. */
  async function wholeOf(config: Config, pageId: string, value: Value): Promise<Value> {
    const items: unknown[] = [];
    let cursor: string | null = null;
    do {
      const query: string = new URLSearchParams({
        page_size: "100",
        ...(cursor ? { start_cursor: cursor } : {}),
      }).toString();
      // An id comes ready for an address, or not: once undone, it is made so.
      const property = encodeURIComponent(decodeURIComponent(value.id ?? ""));
      const answer = (await call(
        config,
        `/pages/${encodeURIComponent(pageId)}/properties/${property}?${query}`,
      )) as { results?: Record<string, unknown>[]; has_more?: boolean; next_cursor?: string };
      if (!Array.isArray(answer.results)) throw new Error("unexpected Notion response shape");
      items.push(...answer.results.map((item) => item[value.type]));
      cursor = answer.has_more ? (answer.next_cursor ?? null) : null;
      if (answer.has_more && !cursor) throw new Error("unexpected Notion response shape");
    } while (cursor);
    return { ...value, [value.type]: items };
  }

  const isCut = (value: Value) =>
    value.has_more === true ||
    ((value.type === "title" || value.type === "rich_text") &&
      ((value[value.type] ?? []) as { type?: string }[]).filter((item) => item.type === "mention")
        .length >= CUT_AT);

  async function toRemote(config: Config, answer: unknown, columns: string[]) {
    const page = answer as Page;
    if (typeof page?.id !== "string" || !page.properties)
      throw new Error("unexpected Notion response shape");
    const values: Record<string, unknown> = {};
    for (const column of columns) {
      const value = page.properties[column];
      // Absent is not blank: taken for it, the field here would be emptied.
      if (!value) throw new Error(`Notion did not answer for "${column}"`);
      values[column] = readProperty(isCut(value) ? await wholeOf(config, page.id, value) : value);
    }
    return { id: page.id, values };
  }

  const readPage = (config: Config, id: string, columns: string[]) =>
    call(config, `/pages/${encodeURIComponent(id)}?${only(columns)}`) as Promise<Page>;

  /** The columns just written, as stored: from the answer, or read again if it lacks one. */
  async function stored(config: Config, answer: unknown, columns: string[]): Promise<RemoteRecord> {
    const page = answer as Page;
    if (typeof page?.id !== "string") throw new Error("unexpected Notion response shape");
    const whole = columns.every((column) => page.properties?.[column]);
    return toRemote(config, whole ? page : await readPage(config, page.id, columns), columns);
  }

  async function written(config: Config, values: Record<string, unknown>) {
    const { properties } = await sourceOf(config);
    return Object.fromEntries(
      Object.entries(values).map(([column, value]) => {
        const property = properties.get(column);
        if (!property) throw new Error(`Notion has no column "${column}"`);
        return [column, writeProperty(property, value)];
      }),
    );
  }

  return {
    async columns(config) {
      const { properties } = await sourceOf(config);
      return [...properties].map(([name, property]) => ({
        name,
        writable: WRITABLE.has(property.type),
        // A page's id is its own in all of Notion, so the host needs no help
        // to tell which table's records these are.
        ...(property.type === "relation" ? { links: {} } : {}),
      }));
    },
    async fetchRecords(config, columns) {
      const source = await sourceOf(config);
      const records: RemoteRecord[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const answer = (await call(
          config,
          `/data_sources/${encodeURIComponent(source.id)}/query?${only(columns)}`,
          {
            method: "POST",
            body: {
              page_size: 100,
              result_type: "page",
              // In an order that an edit made meanwhile does not change.
              sorts: [{ timestamp: "created_time", direction: "ascending" }],
              ...(cursor ? { start_cursor: cursor } : {}),
            },
          },
        )) as {
          results?: unknown[];
          has_more?: boolean;
          next_cursor?: string | null;
          request_status?: { type?: string };
        };
        if (!Array.isArray(answer.results)) throw new Error("unexpected Notion response shape");
        if (answer.request_status?.type === "incomplete") break;
        for (const result of answer.results) records.push(await toRemote(config, result, columns));
        if (!answer.has_more) return records;
        if (!answer.next_cursor) throw new Error("unexpected Notion response shape");
        cursor = answer.next_cursor;
      }
      throw new Error("more than 10000 records: too many to keep in step");
    },
    async createRecord(config, values) {
      const source = await sourceOf(config);
      const answer = await call(config, "/pages", {
        method: "POST",
        body: {
          parent: { type: "data_source_id", data_source_id: source.id },
          properties: await written(config, values),
        },
      });
      return stored(config, answer, Object.keys(values));
    },
    async updateRecord(config, id, values) {
      const properties = await written(config, values);
      // A period is one date here, its start. Its end is not ours to remove.
      const { properties: types } = await sourceOf(config);
      const dates = Object.keys(values).filter(
        (column) => types.get(column)?.type === "date" && !isBlank(values[column]),
      );
      if (dates.length > 0) {
        const page = await readPage(config, id, dates);
        for (const column of dates) {
          const start = String(values[column]);
          const end = (page.properties[column]?.date as { end?: string | null } | null)?.end;
          const sameSort = end?.includes("T") === start.includes("T");
          if (end && sameSort && Date.parse(end) >= Date.parse(start))
            properties[column] = { date: { start, end } };
        }
      }
      const answer = await call(config, `/pages/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: { properties },
      });
      return stored(config, answer, Object.keys(values));
    },
  };
}
