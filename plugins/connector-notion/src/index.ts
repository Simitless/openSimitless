import { safeFetchText } from "@simitless/connector-http";
import { type ConnectorPlugin, definePlugin } from "@simitless/plugin-sdk";
import { notionTwoWay } from "./twoWay";
import { flattenNotionProperty, type NotionProperty } from "./values";

export { flattenNotionProperty };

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
    {
      key: "databaseId",
      label: "Database ID",
      kind: "text",
      required: true,
    },
    {
      key: "apiKey",
      label: "Internal integration token",
      kind: "secret",
      required: true,
      help: "of an integration this database is shared with in Notion; to write to it, one that may insert and update content — {secret:NAME}",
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
  twoWay: notionTwoWay(),
};

export default definePlugin({
  name: "@simitless/connector-notion",
  version: "0.1.0",
  connectors: [notion],
});
