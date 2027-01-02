import { safeFetch } from "@simitless/connector-http";
import {
  type ConnectorPlugin,
  definePlugin,
  type RemoteColumn,
  type RemoteRecord,
  type TwoWayConnector,
} from "@simitless/plugin-sdk";

/**
 * HubSpot: contacts, companies, deals, tickets and custom objects, read or
 * kept in step (B174).
 *
 * The version is part of every path. HubSpot supports one for eighteen months
 * after its release, so this one until March 2028.
 */
const VERSION = "2026-09";
const HOST = "https://api.hubapi.com";
const PAGE = 100;
/** 20,000 records, which is what the host reads of a table. */
const MAX_SYNC_PAGES = 200;
/** One page more than the host takes of a one-way sync, so that it can say it left some. */
const MAX_ROW_PAGES = 21;
/** The smallest accounts may ask a hundred times in ten seconds. */
const PAUSE_MS = 110;

/** What a link can be to. A custom object has an id of its account's own, and is not offered. */
const LINKED = { contacts: "Contacts", companies: "Companies", deals: "Deals", tickets: "Tickets" };
/** A column of links is called `associations.companies`: a property's name has no dot. */
const LINK_COLUMN = /^associations\.(contacts|companies|deals|tickets)$/;
const linkedTypeOf = (column: string) => LINK_COLUMN.exec(column)?.[1];
/** Records asked about at once; the answer grows with what they are linked to. */
const LINK_BATCH = 100;
/** Pages of one record's links. Past this something is wrong, and half a list must not pass for all. */
const MAX_LINK_PAGES = 50;

interface Property {
  name: string;
  label: string;
  type: string;
  fieldType: string;
  calculated?: boolean;
  modificationMetadata?: { readOnlyValue?: boolean };
}

interface HubSpotObject {
  id: string;
  properties?: Record<string, unknown>;
}

type Config = Record<string, unknown>;
type Fetch = typeof safeFetch;

/** What HubSpot says is wrong. Every part of its error is documented as optional. */
export function hubspotError(status: number, text: string): string {
  let message = "";
  let policy = "";
  try {
    const body = JSON.parse(text) as { message?: unknown; policyName?: unknown };
    if (typeof body.message === "string") message = body.message;
    if (typeof body.policyName === "string") policy = body.policyName;
  } catch {
    // Not JSON: the status is all there is.
  }
  if (status === 429)
    return policy === "DAILY"
      ? "HubSpot: this account has used all its requests for today"
      : "HubSpot asks to slow down; try again in a minute";
  return message ? `HubSpot: ${message}` : `HubSpot returned HTTP ${status}`;
}

const isYesNo = (property: Property) =>
  property.type === "bool" || property.fieldType === "booleancheckbox";
const isSeveral = (property: Property) =>
  property.type === "enumeration" && property.fieldType === "checkbox";

/**
 * A value as HubSpot sends it, which is text whatever the property is, as what
 * it means. Options come as their internal value and not their label: the
 * label is somebody's to reword.
 */
export function readValue(property: Property, value: unknown): unknown {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value);
  if (isYesNo(property)) return text === "true";
  if (isSeveral(property)) return text.split(";").filter(Boolean);
  if (property.type === "number") {
    const number = Number(text);
    return Number.isFinite(number) ? number : text;
  }
  return text;
}

/** A value as HubSpot takes it. Empty text is what clears a property. */
export function writeValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  return Array.isArray(value) ? value.map(String).join(";") : String(value);
}

/** `fetch` and the pause are given so that a test needs neither the network nor the wait. */
export function hubspotConnector(fetch: Fetch = safeFetch, pauseMs = PAUSE_MS): ConnectorPlugin {
  async function call(
    config: Config,
    path: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<unknown> {
    const apiKey = String(config.apiKey ?? "").trim();
    if (!apiKey) throw new Error("a service key is required");
    const response = await fetch(`${HOST}${path}`, {
      method: init.method ?? "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${apiKey}`,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    if (!response.ok) throw new Error(hubspotError(response.status, response.text));
    // Taking a link away is answered with nothing.
    return response.text.trim() === "" ? {} : JSON.parse(response.text);
  }

  const objectType = (config: Config) => {
    const type = String(config.objectType ?? "").trim();
    if (!type) throw new Error("an object type is required, such as contacts");
    return encodeURIComponent(type);
  };
  const objects = (config: Config) => `/crm/objects/${VERSION}/${objectType(config)}`;

  // One reading of the definitions a run: the host hands the same config
  // object to every call of one, and nothing outlives it.
  const known = new WeakMap<Config, Promise<Map<string, Property>>>();
  function propertiesOf(config: Config): Promise<Map<string, Property>> {
    let read = known.get(config);
    if (!read) {
      read = call(config, `/crm/properties/${VERSION}/${objectType(config)}`).then((answer) => {
        const { results } = answer as { results?: Property[] };
        if (!Array.isArray(results)) throw new Error("unexpected HubSpot response shape");
        return new Map(results.map((property) => [property.name, property]));
      });
      known.set(config, read);
    }
    return read;
  }

  /**
   * What each record is linked to, by record id. HubSpot does not document what
   * it says of a record with no links: left out of the answer, or named among
   * its errors. So one left out has none, and any other error stops the run.
   */
  async function linksOf(
    config: Config,
    to: string,
    ids: string[],
  ): Promise<Map<string, string[]>> {
    const links = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]));
    const path = `/crm/associations/${VERSION}/${objectType(config)}/${to}/batch/read`;
    for (let start = 0; start < ids.length; start += LINK_BATCH) {
      let inputs: { id: string; after?: string }[] = ids
        .slice(start, start + LINK_BATCH)
        .map((id) => ({ id }));
      for (let page = 0; inputs.length > 0; page++) {
        if (page === MAX_LINK_PAGES)
          throw new Error("HubSpot: a record has too many links to read");
        const answer = (await call(config, path, { method: "POST", body: { inputs } })) as {
          results?: {
            from?: { id?: unknown };
            to?: { toObjectId?: unknown }[];
            paging?: { next?: { after?: string } };
          }[];
          errors?: { message?: string }[];
        };
        if (!Array.isArray(answer.results)) throw new Error("unexpected HubSpot response shape");
        const problem = (answer.errors ?? []).find(
          (error) => !JSON.stringify(error).includes("NO_ASSOCIATIONS_FOUND"),
        );
        if (problem) throw new Error(`HubSpot: ${problem.message ?? "links could not be read"}`);
        inputs = [];
        for (const result of answer.results) {
          const id = String(result.from?.id);
          const found = links.get(id);
          if (!found || !Array.isArray(result.to))
            throw new Error("unexpected HubSpot response shape");
          // Documented as text and shown as a number.
          for (const other of result.to) found.add(String(other.toObjectId));
          const after = result.paging?.next?.after;
          if (after) inputs.push({ id, after });
        }
      }
    }
    return new Map([...links].map(([id, found]) => [id, [...found]]));
  }

  const split = (columns: string[]) => ({
    properties: columns.filter((column) => !linkedTypeOf(column)),
    links: columns.filter((column) => linkedTypeOf(column)),
  });

  /** Make a record's links these and no others; what stays keeps its label there. */
  async function writeLinks(config: Config, id: string, values: Record<string, unknown>) {
    for (const [column, value] of Object.entries(values)) {
      const to = linkedTypeOf(column);
      if (!to) continue;
      const wanted = new Set(Array.isArray(value) ? value.map(String) : []);
      const has = new Set((await linksOf(config, to, [id])).get(id));
      const record = `${objects(config)}/${encodeURIComponent(id)}/associations`;
      // Added first: stopped half way, a record has a link too many and not one too few.
      for (const other of wanted)
        if (!has.has(other))
          await call(config, `${record}/default/${to}/${encodeURIComponent(other)}`, {
            method: "PUT",
          });
      for (const other of has)
        if (!wanted.has(other))
          await call(config, `${record}/${to}/${encodeURIComponent(other)}`, { method: "DELETE" });
    }
  }

  const query = (columns: string[], more: Record<string, string> = {}) =>
    new URLSearchParams({ ...more, properties: columns.join(",") }).toString();

  /**
   * HubSpot leaves a property it does not know out of the answer without a
   * word, and sends `null` for one that is empty. Read as the same thing, a
   * property deleted there would empty the field here on every record.
   */
  async function toRemote(
    config: Config,
    object: HubSpotObject,
    columns: string[],
  ): Promise<RemoteRecord> {
    const properties = await propertiesOf(config);
    if (typeof object?.id !== "string") throw new Error("unexpected HubSpot response shape");
    const values: Record<string, unknown> = {};
    for (const column of columns) {
      const property = properties.get(column);
      if (!property || !object.properties || !(column in object.properties))
        throw new Error(`HubSpot did not answer for "${column}"`);
      values[column] = readValue(property, object.properties[column]);
    }
    return { id: object.id, values };
  }

  async function readAll(
    config: Config,
    columns: string[],
    maxPages: number,
  ): Promise<{ records: RemoteRecord[]; whole: boolean }> {
    const records: RemoteRecord[] = [];
    let after: string | undefined;
    for (let page = 0; page < maxPages; page++) {
      const answer = (await call(
        config,
        `${objects(config)}?${query(columns, { limit: String(PAGE), ...(after ? { after } : {}) })}`,
      )) as { results?: HubSpotObject[]; paging?: { next?: { after?: string } } };
      if (!Array.isArray(answer.results)) throw new Error("unexpected HubSpot response shape");
      for (const object of answer.results) records.push(await toRemote(config, object, columns));
      after = answer.paging?.next?.after;
      if (!after) return { records, whole: true };
    }
    return { records, whole: false };
  }

  const pick = (values: Record<string, unknown>, columns: string[]) =>
    Object.fromEntries(columns.map((column) => [column, values[column]]));

  const written = (values: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, writeValue(value)]));

  /** The columns just written, as stored: from the answer, or read again if it lacks one. */
  async function stored(config: Config, answer: unknown, columns: string[]): Promise<RemoteRecord> {
    const object = answer as HubSpotObject;
    if (typeof object?.id !== "string") throw new Error("unexpected HubSpot response shape");
    const properties = object.properties ?? {};
    if (columns.every((column) => column in properties)) {
      // What else is in the answer is left out rather than half converted.
      return toRemote(config, object, columns);
    }
    const again = await call(
      config,
      `${objects(config)}/${encodeURIComponent(object.id)}?${query(columns)}`,
    );
    return toRemote(config, again as HubSpotObject, columns);
  }

  const twoWay: TwoWayConnector = {
    async columns(config): Promise<RemoteColumn[]> {
      const own = objectType(config).toLowerCase();
      return [
        ...[...(await propertiesOf(config)).values()].map((property) => ({
          name: property.name,
          label: property.label,
          writable:
            property.calculated !== true && property.modificationMetadata?.readOnlyValue !== true,
        })),
        ...Object.entries(LINKED)
          .filter(([type]) => type !== own)
          .map(([type, label]) => ({
            name: `associations.${type}`,
            label,
            writable: true,
            links: { objectType: type },
          })),
      ];
    },
    async fetchRecords(config, columns) {
      const asked = split(columns);
      const { records, whole } = await readAll(config, asked.properties, MAX_SYNC_PAGES);
      if (!whole)
        throw new Error(`more than ${MAX_SYNC_PAGES * PAGE} records: too many to keep in step`);
      const ids = records.map((record) => record.id);
      for (const column of asked.links) {
        const links = await linksOf(config, linkedTypeOf(column) ?? "", ids);
        for (const record of records) record.values[column] = links.get(record.id) ?? [];
      }
      return records;
    },
    async createRecord(config, values) {
      const { properties, links } = split(Object.keys(values));
      const answer = await call(config, objects(config), {
        method: "POST",
        body: { properties: written(pick(values, properties)), associations: [] },
      });
      const record = await stored(config, answer, properties);
      // The host finds the record again by its match value if this is refused.
      await writeLinks(config, record.id, values);
      return { id: record.id, values: { ...record.values, ...pick(values, links) } };
    },
    async updateRecord(config, id, values) {
      const { properties, links } = split(Object.keys(values));
      let record: RemoteRecord = { id, values: {} };
      if (properties.length > 0) {
        const answer = await call(config, `${objects(config)}/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: { properties: written(pick(values, properties)) },
        });
        record = await stored(config, answer, properties);
      }
      await writeLinks(config, id, values);
      return { id: record.id, values: { ...record.values, ...pick(values, links) } };
    },
  };

  return {
    kind: "hubspot",
    label: "HubSpot",
    configFields: [
      {
        key: "objectType",
        label: "Object type",
        kind: "text",
        required: true,
        help: "contacts, companies, deals, tickets, or a custom object",
      },
      {
        key: "apiKey",
        label: "Service key",
        kind: "secret",
        required: true,
        help: "a service key with crm.objects.contacts.read, and .write to write to it (or the same for your object type, and for what its links lead to) — {secret:NAME}",
      },
    ],
    // HubSpot has hundreds of properties to a contact and sends only those it
    // is asked for: the ones a field of the table is named after, by their
    // label or by their internal name.
    async fetchRows(config, wanted = []) {
      const properties = [...(await propertiesOf(config)).values()];
      const pairs = wanted.flatMap((field) => {
        const name = field.trim().toLowerCase();
        const property =
          properties.find((candidate) => candidate.name.toLowerCase() === name) ??
          properties.find((candidate) => candidate.label.trim().toLowerCase() === name);
        return property ? [{ field, column: property.name }] : [];
      });
      if (pairs.length === 0)
        throw new Error("no field of this table is named after a HubSpot property");
      const columns = [...new Set(pairs.map((pair) => pair.column))];
      const { records } = await readAll(config, columns, MAX_ROW_PAGES);
      return records.map((record) =>
        Object.fromEntries(pairs.map((pair) => [pair.field, record.values[pair.column]])),
      );
    },
    twoWay,
  };
}

export default definePlugin({
  name: "@simitless/connector-hubspot",
  version: "0.1.0",
  connectors: [hubspotConnector()],
});
