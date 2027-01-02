import { atPath, safeFetchText } from "@simitless/connector-http";
import { dataSchema } from "@simitless/core";
import {
  type EnrichedValue,
  type EnrichmentConfig,
  pendingEnrichment,
} from "@simitless/field-enrichment";
import { and, eq, sql } from "drizzle-orm";
import type { DataConnection } from "../../db/routing";
import { bus } from "../../realtime";
import { acquireSecrets } from "../credentialPool";
import { secretRefsIn, substituteSecrets } from "../credentials";
import { resolveScopeZone } from "../requestZone";
import { entryTableFor } from "./entryTable";
import { issuedTouchRefusal } from "./issued";
import { fromStorage, storageKeyOf } from "./storageEncoding";
import type { FieldRow } from "./validate";

const { types } = dataSchema;

/** One fetch per (entry, field) per pass; a row rarely has more than one. */
const MAX_FETCHES_PER_PASS = 5;

/**
 * Out-of-band enrichment (docs/FORMULA-FUNCTIONS.md §11): after an entry
 * write, fetch external data for its enrichment fields and store the response
 * WITH provenance. The write itself never waits on a third party — this runs
 * fire-and-forget after the response is sent, like the dependency recompute.
 *
 * The stored `hash` (input + source template + result path) is the change
 * detector: editing an unrelated field re-runs this pass but fetches nothing,
 * so a busy table does not hammer the API. `force` (the explicit recalculation
 * action) refetches even when the hash matches — that is how someone refreshes
 * stale data on purpose.
 *
 * Failures are stored on the cell (`error`), never thrown into the write path:
 * a third party being down turns into a visible ⚠ on the rows it touched, not
 * into failed saves.
 */
export function scheduleEnrichment(
  connection: DataConnection,
  event: { workspaceId: string; appId: string; typeId: string; entryId: string },
  options: { force?: boolean } = {},
): void {
  void enrichEntry(connection, event, options).catch((error) =>
    console.error("[enrich] failed:", error),
  );
}

export async function enrichEntry(
  connection: DataConnection,
  event: { workspaceId: string; appId: string; typeId: string; entryId: string },
  { force = false }: { force?: boolean } = {},
): Promise<void> {
  const { db } = connection;
  const fields = (await db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(
      and(eq(types.workspaceId, event.workspaceId), eq(types.parentId, event.typeId)),
    )) as FieldRow[];
  const enrichmentFields = fields.filter((field) => field.kind === "enrichment");
  if (enrichmentFields.length === 0) return;

  const table = entryTableFor(event.typeId);
  const [row] = await db
    .select({ data: table.data })
    .from(table)
    .where(and(eq(table.workspaceId, event.workspaceId), eq(table.id, event.entryId)))
    .limit(1);
  if (!row) return;
  const data = fromStorage(fields, row.data);
  // The workspace's zone, never a writer's: an enrichment runs after the
  // write, with nobody watching, and its inputs are formulas that read dates
  // as a calculation field's do (B132, #473).
  const zone = await resolveScopeZone(event.workspaceId);

  let fetched = 0;
  let changed = false;
  for (const field of enrichmentFields) {
    if (fetched >= MAX_FETCHES_PER_PASS) break;
    // Field ids are server-minted UUIDs; refuse anything else rather than
    // interpolating it into the jsonb path below.
    if (!/^[A-Za-z0-9-]+$/.test(field.id)) continue;
    const config = (field.config ?? {}) as EnrichmentConfig;
    const pending = pendingEnrichment(config, data, zone);
    if (pending === null) continue;
    // B179 — an issued record keeps what it was issued with.
    if (await issuedTouchRefusal(db, event.workspaceId, event.typeId, field.id, [event.entryId]))
      continue;
    const { url, hash, inputs } = pending;
    // Human-readable provenance: the value itself for the single-input form,
    // "lat=48.85, lon=2.35" for named inputs.
    const input =
      "input" in inputs && Object.keys(inputs).length === 1
        ? inputs.input!
        : Object.entries(inputs)
            .map(([name, value]) => `${name}=${value}`)
            .join(", ");
    const current = data[field.id] as Partial<EnrichedValue> | undefined;
    // Up to date (and not a stored failure being explicitly retried) → skip.
    if (!force && current?.hash === hash && current.error === undefined) continue;

    fetched += 1;
    let next: EnrichedValue;
    try {
      // {secret:NAME} references resolve HERE, at fetch time, from the
      // workspace credential store — never through configs. ONE acquisition
      // per name covers the URL and every header, so one outbound request
      // costs one rate-limit slot; the pool (credentialPool.ts) picks a key
      // with capacity and queues when all are saturated. URL secrets are
      // URL-encoded; header secrets are sent raw.
      const headerTemplates = Object.entries(config.headers ?? {}).filter(
        (pair): pair is [string, string] => typeof pair[1] === "string",
      );
      const secretNames = [
        ...secretRefsIn(url),
        ...headerTemplates.flatMap(([, value]) => secretRefsIn(value)),
      ];
      const resolved = await acquireSecrets(db, event.workspaceId, secretNames);
      const finalUrl = substituteSecrets(url, resolved, encodeURIComponent);
      const headers: Record<string, string> = {};
      for (const [name, value] of headerTemplates) {
        headers[name] = substituteSecrets(value, resolved);
      }
      // safeFetchText is the connector-http SSRF guard: public hosts only,
      // re-validated across redirects, size- and time-bounded; auth headers
      // are dropped on cross-host redirects.
      const text = await safeFetchText(finalUrl, headers);
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        json = text; // non-JSON sources store the raw text
      }
      const kept = config.resultPath ? atPath(json, String(config.resultPath)) : json;
      next = {
        value: kept ?? null,
        input,
        hash,
        source: new URL(url).hostname,
        fetchedAt: new Date().toISOString(),
      };
    } catch (error) {
      next = {
        value: null,
        input,
        hash,
        source: safeHostname(url),
        fetchedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      };
    }

    // Surgical write: set ONLY this key, so a user edit that landed while the
    // fetch was in flight is not clobbered by a stale whole-row update.
    await db
      .update(table)
      .set({
        data: sql`jsonb_set(${table.data}, ${sql.raw(`'{${storageKeyOf(field)}}'`)}, ${JSON.stringify(next)}::jsonb)`,
        updatedAt: new Date(),
      })
      .where(and(eq(table.workspaceId, event.workspaceId), eq(table.id, event.entryId)));
    changed = true;
  }

  if (changed) {
    bus.publish({
      scope: "entries",
      action: "updated",
      workspaceId: event.workspaceId,
      appId: event.appId,
      typeId: event.typeId,
      id: event.entryId,
    });
  }
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "?";
  }
}
