import { safeFetchText } from "@simitless/connector-http";
import { type ConnectorPlugin, definePlugin } from "@simitless/plugin-sdk";

/** 100 records/page (Airtable's own cap) × 20 pages — matches syncConnector's own 2000-row ceiling. */
const MAX_PAGES = 20;

interface AirtableRecord {
  id: string;
  fields: Record<string, unknown>;
}

interface AirtableListResponse {
  records?: AirtableRecord[];
  offset?: string;
}

/** Each Airtable record's `fields` flattened to a row, plus its own record id. */
export function recordsToRows(records: AirtableRecord[]): Record<string, unknown>[] {
  return records.map((record) => ({ id: record.id, ...record.fields }));
}

/** Pure so pagination/encoding can be tested without a network call. */
export function airtableListUrl(baseId: string, table: string, offset?: string): string {
  const url = new URL(
    `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(table)}`,
  );
  if (offset) url.searchParams.set("offset", offset);
  return url.toString();
}

const airtable: ConnectorPlugin = {
  kind: "airtable",
  label: "Airtable",
  configFields: [
    { key: "baseId", label: "Base ID", kind: "text", required: true, help: "appXXXXXXXXXXXXXX" },
    { key: "table", label: "Table name or ID", kind: "text", required: true },
    {
      key: "apiKey",
      label: "Personal access token",
      kind: "secret",
      required: true,
      help: "a token with data.records:read on this base — {secret:NAME}",
    },
  ],
  async fetchRows(config) {
    const baseId = String(config.baseId ?? "").trim();
    const table = String(config.table ?? "").trim();
    const apiKey = String(config.apiKey ?? "").trim();
    if (!baseId) throw new Error("a base id is required");
    if (!table) throw new Error("a table name or id is required");
    if (!apiKey) throw new Error("a personal access token is required");

    const rows: Record<string, unknown>[] = [];
    let offset: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const text = await safeFetchText(airtableListUrl(baseId, table, offset), {
        authorization: `Bearer ${apiKey}`,
      });
      let json: AirtableListResponse;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("Airtable did not return valid JSON");
      }
      if (!Array.isArray(json.records)) throw new Error("unexpected Airtable response shape");
      rows.push(...recordsToRows(json.records));
      if (!json.offset) break;
      offset = json.offset;
    }
    return rows;
  },
};

export default definePlugin({
  name: "@simitless/connector-airtable",
  version: "0.1.0",
  connectors: [airtable],
});
