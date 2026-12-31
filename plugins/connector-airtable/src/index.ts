import { safeFetch, safeFetchText } from "@simitless/connector-http";
import {
  type ConnectorPlugin,
  definePlugin,
  type RemoteRecord,
  type TwoWayConnector,
} from "@simitless/plugin-sdk";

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
export function airtableListUrl(
  baseId: string,
  table: string,
  offset?: string,
  columns: string[] = [],
): string {
  const url = new URL(
    `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(table)}`,
  );
  if (offset) url.searchParams.set("offset", offset);
  for (const column of columns) url.searchParams.append("fields[]", column);
  return url.toString();
}

/** 10,000 records: at Airtable's pace, twenty seconds of reading. */
const MAX_SYNC_PAGES = 100;
/** Airtable allows five requests a second on a base, and shuts out for thirty past it. */
const PAUSE_MS = 220;

type Fetch = typeof safeFetch;

/** What Airtable says is wrong. Its error is an object, or for some just a word. */
export function airtableError(status: number, text: string): string {
  if (status === 429) return "Airtable asks to slow down; try again in a minute";
  let said = "";
  try {
    const { error } = JSON.parse(text) as {
      error?: string | { type?: string; message?: string };
    };
    said = typeof error === "string" ? error : (error?.message ?? error?.type ?? "");
  } catch {
    // Not JSON: the status is all there is.
  }
  return said ? `Airtable: ${said}` : `Airtable returned HTTP ${status}`;
}

/** `fetch` and the pause are given so that a test needs neither the network nor the wait. */
export function airtableTwoWay(fetch: Fetch = safeFetch, pauseMs = PAUSE_MS): TwoWayConnector {
  async function call(
    config: Record<string, unknown>,
    url: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<unknown> {
    const response = await fetch(url, {
      method: init.method ?? "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${String(config.apiKey ?? "").trim()}`,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    if (!response.ok) throw new Error(airtableError(response.status, response.text));
    return JSON.parse(response.text);
  }
  const target = (config: Record<string, unknown>) =>
    [String(config.baseId ?? "").trim(), String(config.table ?? "").trim()] as const;
  const toRemote = (answer: unknown): RemoteRecord => {
    const record = answer as Partial<AirtableRecord>;
    if (typeof record?.id !== "string") throw new Error("unexpected Airtable response shape");
    return { id: record.id, values: record.fields ?? {} };
  };
  return {
    async fetchRecords(config, columns) {
      const records: RemoteRecord[] = [];
      let offset: string | undefined;
      for (let page = 0; page < MAX_SYNC_PAGES; page++) {
        const answer = (await call(
          config,
          airtableListUrl(...target(config), offset, columns),
        )) as AirtableListResponse;
        if (!Array.isArray(answer.records)) throw new Error("unexpected Airtable response shape");
        records.push(...answer.records.map(toRemote));
        if (!answer.offset) return records;
        offset = answer.offset;
      }
      throw new Error(`more than ${MAX_SYNC_PAGES * 100} records: too many to keep in step`);
    },
    // No `typecast`: with it Airtable adds an option it does not know to the
    // base's own list, and a misspelling here becomes a choice there.
    async createRecord(config, fields) {
      const url = airtableListUrl(...target(config));
      return toRemote(await call(config, url, { method: "POST", body: { fields } }));
    },
    // PATCH: a PUT empties every column that is not sent.
    async updateRecord(config, id, fields) {
      const url = `${airtableListUrl(...target(config))}/${encodeURIComponent(id)}`;
      return toRemote(await call(config, url, { method: "PATCH", body: { fields } }));
    },
  };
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
      help: "a token with data.records:read on this base, and data.records:write to write to it — {secret:NAME}",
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
  twoWay: airtableTwoWay(),
};

export default definePlugin({
  name: "@simitless/connector-airtable",
  version: "0.1.0",
  connectors: [airtable],
});
