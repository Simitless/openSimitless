import { safeFetchText } from "@simitless/connector-http";
import { type ConnectorPlugin, definePlugin } from "@simitless/plugin-sdk";

/** 100 pages/request (Notion's own cap) × 20 requests — matches Airtable's connector ceiling. */
const MAX_PAGES = 20;
const NOTION_VERSION = "2022-06-28";

interface NotionQueryResponse {
  results?: NotionPage[];
  has_more?: boolean;
  next_cursor?: string | null;
}

interface NotionPage {
  id: string;
  properties: Record<string, NotionProperty>;
}

/** Loosely typed — Notion's property union has ~20 members and this only reads a handful of keys per branch. */
type NotionProperty = { type: string } & Record<string, unknown>;

interface RichTextItem {
  plain_text?: string;
}

function joinRichText(items: unknown): string {
  return Array.isArray(items)
    ? items.map((item: RichTextItem) => item.plain_text ?? "").join("")
    : "";
}

/**
 * Notion's property value is a type-tagged, often deeply nested shape (a
 * select is `{select: {name}}`, a formula is `{formula: {type, string?,
 * number?, ...}}`) — this reduces each to the plain scalar/string a maker's
 * field actually wants, the same job `rowsToEntryData` leaves to a connector
 * rather than the host, since only the connector knows its source's shape.
 * Pure, so it is unit-testable without hitting Notion's API.
 */
export function flattenNotionProperty(prop: NotionProperty): unknown {
  switch (prop.type) {
    case "title":
    case "rich_text":
      return joinRichText(prop[prop.type]);
    case "number":
      return prop.number ?? null;
    case "checkbox":
      return Boolean(prop.checkbox);
    case "select":
    case "status": {
      const value = prop[prop.type] as { name?: string } | null;
      return value?.name ?? null;
    }
    case "multi_select": {
      const values = prop.multi_select as { name?: string }[] | undefined;
      return (values ?? []).map((value) => value.name ?? "").join(", ");
    }
    case "date": {
      const value = prop.date as { start?: string; end?: string | null } | null;
      if (!value?.start) return null;
      return value.end ? `${value.start}..${value.end}` : value.start;
    }
    case "url":
    case "email":
    case "phone_number":
    case "created_time":
    case "last_edited_time":
      return prop[prop.type] ?? null;
    case "people": {
      const people = prop.people as { name?: string; id: string }[] | undefined;
      return (people ?? []).map((person) => person.name ?? person.id).join(", ");
    }
    case "created_by":
    case "last_edited_by": {
      const person = prop[prop.type] as { name?: string; id: string } | undefined;
      return person?.name ?? person?.id ?? null;
    }
    case "files": {
      const files = prop.files as { name?: string }[] | undefined;
      return (files ?? []).map((file) => file.name ?? "").join(", ");
    }
    case "relation": {
      const relations = prop.relation as { id: string }[] | undefined;
      return (relations ?? []).map((relation) => relation.id).join(", ");
    }
    case "unique_id": {
      const value = prop.unique_id as { prefix?: string | null; number?: number } | undefined;
      if (value === undefined) return null;
      return value.prefix ? `${value.prefix}-${value.number}` : (value.number ?? null);
    }
    case "formula":
    case "rollup": {
      const inner = prop[prop.type] as
        | { type?: string; string?: string; number?: number; boolean?: boolean; date?: unknown }
        | undefined;
      if (!inner) return null;
      if (inner.type === "string") return inner.string ?? null;
      if (inner.type === "number") return inner.number ?? null;
      if (inner.type === "boolean") return Boolean(inner.boolean);
      if (inner.type === "date") return flattenNotionProperty({ type: "date", date: inner.date });
      return null; // rollup "array" and anything else unhandled
    }
    default:
      return null;
  }
}

/** A Notion page flattened to a row: its id plus every property, by property name. */
export function pageToRow(page: NotionPage): Record<string, unknown> {
  const row: Record<string, unknown> = { id: page.id };
  for (const [name, prop] of Object.entries(page.properties)) {
    row[name] = flattenNotionProperty(prop);
  }
  return row;
}

const notion: ConnectorPlugin = {
  kind: "notion",
  label: "Notion",
  configFields: [
    { key: "databaseId", label: "Database ID", kind: "text", required: true },
    {
      key: "apiKey",
      label: "Internal integration token",
      kind: "secret",
      required: true,
      help: "shared with this database inside Notion — {secret:NAME}",
    },
  ],
  async fetchRows(config) {
    const databaseId = String(config.databaseId ?? "").trim();
    const apiKey = String(config.apiKey ?? "").trim();
    if (!databaseId) throw new Error("a database id is required");
    if (!apiKey) throw new Error("an integration token is required");

    const headers = {
      authorization: `Bearer ${apiKey}`,
      "notion-version": NOTION_VERSION,
      "content-type": "application/json",
    };
    const rows: Record<string, unknown>[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const body = JSON.stringify({
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      });
      const text = await safeFetchText(
        `https://api.notion.com/v1/databases/${encodeURIComponent(databaseId)}/query`,
        headers,
        { method: "POST", body },
      );
      let json: NotionQueryResponse;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("Notion did not return valid JSON");
      }
      if (!Array.isArray(json.results)) throw new Error("unexpected Notion response shape");
      rows.push(...json.results.map(pageToRow));
      if (!json.has_more || !json.next_cursor) break;
      cursor = json.next_cursor;
    }
    return rows;
  },
};

export default definePlugin({
  name: "@simitless/connector-notion",
  version: "0.1.0",
  connectors: [notion],
});
