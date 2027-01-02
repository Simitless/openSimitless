import { dataSchema } from "@simitless/core";
import type {
  FieldConfig,
  PluginRegistry,
  RemoteRecord,
  TwoWayConnector,
} from "@simitless/plugin-sdk";
import { and, eq } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { writeRulesOf } from "../entries/constraints";
import { entryTableFor } from "../entries/entryTable";
import type { RecomputeEvent } from "../entries/recompute";
import { fromStorage } from "../entries/storageEncoding";
import type { FieldRow } from "../entries/validate";
import { matchValueOf, type SyncableConnector } from "./match";
import {
  type Agreed,
  agreedAfter,
  agreedOfNew,
  columnError,
  digestOf,
  isLinkKind,
  meet,
  mergeRecord,
  type TwoWayConfig,
} from "./merge";
import { linkPairsOf } from "./recordLinks";
import { createRow, type RowScope, updateRow } from "./writeRow";

/**
 * B173 — keep a table and a service in step.
 *
 * One run reads both sides whole, decides everything (`merge.ts`), then
 * writes. The service's plugin only moves records.
 *
 * - **Nothing is ever deleted.** A record gone from one side stops being
 *   synced and stays on the other. Spreading a deletion turns one slip, or
 *   one bad answer from a service, into a loss on both sides.
 * - **It can stop anywhere.** Each record is written with its own link, and
 *   one added to the service whose link was never written is found again by
 *   its match value.
 */

const { connectorLinks } = dataSchema;

/**
 * Records written to the service in one run. A service allows a handful a
 * second and somebody may be waiting on the button; the rest goes next time.
 */
export const MAX_SENDS = 200;
/** After this many refusals in a row it is the key or the service, not the record. */
const GIVE_UP_AFTER = 5;
const MAX_HERE = 20_000;
const MAX_ERRORS = 20;

interface HereRecord {
  id: string;
  /** As compared: a link is the part of it both sides can name. */
  values: Record<string, unknown>;
  /** As stored. */
  raw: Record<string, unknown>;
}

export interface TwoWayResult {
  fetched: number;
  /** Written here. */
  inserted: number;
  updated: number;
  /** Written to the service. */
  sentNew: number;
  sentChanged: number;
  /** Fields both sides had changed; the preferred side's value stands. */
  conflicts: number;
  /** Records gone from one side since the last run, kept on the other. */
  gone: number;
  /** Records left out: no match value, or one that several records share. */
  unclear: number;
  /** Left for the next run by `MAX_SENDS`. */
  waiting: number;
  failed: number;
  errors: string[];
}

export async function syncBothWays(
  db: DataDb,
  registry: PluginRegistry,
  connector: SyncableConnector,
  fields: FieldRow[],
  service: TwoWayConnector,
  /** With its secrets filled in. */
  config: Record<string, unknown>,
  settings: TwoWayConfig,
  options: { preview?: boolean } = {},
): Promise<{ result: TwoWayResult; written: RecomputeEvent[] }> {
  const fieldById = new Map(fields.map((field) => [field.id, field]));
  // A field deleted since is no reason to stop the others.
  const pairs = settings.fields.filter((pair) => fieldById.has(pair.fieldId));
  const matchPair = pairs.find((pair) => pair.fieldId === connector.config.matchFieldId);
  const matchField = matchPair && fieldById.get(matchPair.fieldId);
  if (!matchPair || !matchField)
    throw new Error("the field records are matched on is not among the fields kept in step");

  const rules = await writeRulesOf(db, connector.workspaceId, connector.typeId);
  const scope: RowScope = {
    db,
    registry,
    fields,
    rules,
    workspaceId: connector.workspaceId,
    appId: connector.appId,
    typeId: connector.typeId,
    by: connector.id,
  };
  const asStored = (fieldId: string, value: unknown) => {
    const field = fieldById.get(fieldId);
    const plugin = field && registry.getFieldType(field.kind);
    if (!field || !plugin?.normalize || value === null || value === undefined) return value;
    try {
      return plugin.normalize(value, (field.config ?? {}) as FieldConfig, { zone: rules.zone });
    } catch {
      return value;
    }
  };

  const columns = service.columns ? await service.columns(config) : null;
  if (columns) {
    const linked = pairs.filter((pair) => isLinkKind(fieldById.get(pair.fieldId)?.kind ?? ""));
    const problem = columnError(pairs, columns, new Set(linked.map((pair) => pair.fieldId)));
    if (problem) throw new Error(problem);
  }
  const linkPairs = await linkPairsOf(db, connector, pairs, fieldById, columns);
  const linkByField = new Map(linkPairs.map((one) => [one.pair.fieldId, one]));
  const comparedHere = (raw: Record<string, unknown>) => ({
    ...raw,
    ...Object.fromEntries(
      linkPairs.map((one) => [one.pair.fieldId, one.splitHere(raw[one.pair.fieldId]).known]),
    ),
  });
  const comparedThere = (raw: Record<string, unknown>) => ({
    ...raw,
    ...Object.fromEntries(
      linkPairs.map((one) => [one.pair.column, one.splitThere(raw[one.pair.column]).known]),
    ),
  });

  // The service first: it is the slow half, and what is read here should be
  // as fresh as it can be when it is written over.
  const rawThere = new Map<string, Record<string, unknown>>();
  const there = (
    await service.fetchRecords(
      config,
      pairs.map((pair) => pair.column),
    )
  ).map((record) => {
    rawThere.set(record.id, record.values);
    return { id: record.id, values: comparedThere(record.values) };
  });
  const linksThere = (record: RemoteRecord) =>
    new Map(
      linkPairs.map((one) => [
        one.pair.fieldId,
        one.splitThere(rawThere.get(record.id)?.[one.pair.column]),
      ]),
    );
  /** A field for one record, and several of them in the service: left as they both are. */
  const tooMany = (record: RemoteRecord) => {
    const fieldIds = new Set<string>();
    for (const [fieldId, links] of linksThere(record)) {
      if (!linkByField.get(fieldId)?.single || links.known.length + links.rest.length < 2) continue;
      fieldIds.add(fieldId);
      fail(
        `"${fieldById.get(fieldId)?.name}" holds one record, and the service has several for it`,
      );
    }
    return fieldIds;
  };
  const table = entryTableFor(connector.typeId);
  const rows = await db
    .select({ id: table.id, data: table.data })
    .from(table)
    .where(eq(table.workspaceId, connector.workspaceId))
    .limit(MAX_HERE + 1);
  if (rows.length > MAX_HERE)
    throw new Error(`a table kept in step can hold ${MAX_HERE} records at most`);
  const here: HereRecord[] = rows.map((row) => {
    const raw = fromStorage(fields, row.data);
    return { id: row.id, raw, values: comparedHere(raw) };
  });
  const links = await db
    .select()
    .from(connectorLinks)
    .where(eq(connectorLinks.connectorId, connector.id));

  const result: TwoWayResult = {
    fetched: there.length,
    inserted: 0,
    updated: 0,
    sentNew: 0,
    sentChanged: 0,
    conflicts: 0,
    gone: 0,
    unclear: 0,
    waiting: 0,
    failed: 0,
    errors: [],
  };
  const written: RecomputeEvent[] = [];
  const preview = options.preview === true;
  const fail = (error: string) => {
    result.failed++;
    if (result.errors.length < MAX_ERRORS && !result.errors.includes(error))
      result.errors.push(error);
  };

  let sends = 0;
  let refusals = 0;
  /** Write to the service, unless this run has written enough or been refused enough. */
  const send = async (write: () => Promise<RemoteRecord>): Promise<RemoteRecord | null> => {
    if (sends >= MAX_SENDS || refusals >= GIVE_UP_AFTER) {
      result.waiting++;
      return null;
    }
    sends++;
    try {
      const record = await write();
      refusals = 0;
      return record;
    } catch (error) {
      refusals++;
      fail(error instanceof Error ? error.message : String(error));
      return null;
    }
  };
  const link = (remoteId: string) =>
    and(eq(connectorLinks.connectorId, connector.id), eq(connectorLinks.remoteId, remoteId));

  /** Two records known to be the same one. `known` is null when they have just met. */
  const reconcile = async (
    ours: HereRecord,
    theirs: RemoteRecord,
    known: { agreed: Agreed; gone: string | null } | null,
  ) => {
    const before = known?.agreed ?? {};
    const failed = tooMany(theirs);
    const merge = mergeRecord({
      pairs: pairs.filter((pair) => !failed.has(pair.fieldId)),
      prefer: settings.prefer,
      agreed: before,
      here: ours.values,
      there: theirs.values,
      // A link is in this side's terms already.
      asStored: (fieldId, value) => (linkByField.has(fieldId) ? value : asStored(fieldId, value)),
    });
    for (const [fieldId, theirLinks] of linksThere(theirs)) {
      const one = linkByField.get(fieldId);
      if (!one) continue;
      // A list both sides added to holds both additions. Nobody has to win,
      // and the side that lost would lose a link it was never told about.
      if (!one.single && merge.conflicts.includes(fieldId)) {
        const all = [
          ...new Set([ours.values[fieldId], theirs.values[one.pair.column]].flat() as string[]),
        ].sort();
        merge.toHere[fieldId] = all;
        merge.toThere[one.pair.column] = all;
      }
      if (fieldId in merge.toHere)
        merge.toHere[fieldId] = one.forHere(
          merge.toHere[fieldId],
          one.splitHere(ours.raw[fieldId]).rest,
        );
      if (one.pair.column in merge.toThere)
        merge.toThere[one.pair.column] = one.forThere(
          merge.toThere[one.pair.column],
          theirLinks.rest,
        );
    }
    result.conflicts += merge.conflicts.length;
    const changesHere = Object.keys(merge.toHere).length > 0;
    const changesThere = Object.keys(merge.toThere).length > 0;
    if (preview) {
      if (changesHere) result.updated++;
      if (changesThere) result.sentChanged++;
      return;
    }
    const wrote = { here: {} as Record<string, unknown>, there: {} as Record<string, unknown> };
    if (changesHere) {
      const saved = await updateRow(scope, ours.id, merge.toHere, (stored) =>
        Object.keys(merge.toHere).every(
          (fieldId) => digestOf(stored[fieldId]) === digestOf(ours.raw[fieldId]),
        ),
      );
      if (saved.ok) {
        const values = comparedHere(fromStorage(fields, saved.data));
        for (const fieldId of Object.keys(merge.toHere)) wrote.here[fieldId] = values[fieldId];
        if (saved.changed) {
          result.updated++;
          written.push(saved.event);
        }
      } else {
        fail(saved.error);
        for (const fieldId of Object.keys(merge.toHere)) failed.add(fieldId);
      }
    }
    if (changesThere) {
      const saved = await send(() => service.updateRecord(config, theirs.id, merge.toThere));
      const values = comparedThere(saved?.values ?? {});
      for (const pair of pairs) {
        if (!(pair.column in merge.toThere)) continue;
        if (saved) wrote.there[pair.column] = values[pair.column];
        else failed.add(pair.fieldId);
      }
      if (saved) result.sentChanged++;
    }
    const agreed = agreedAfter(
      pairs,
      before,
      { here: ours.values, there: theirs.values },
      wrote,
      failed,
    );
    if (known) {
      if (known.gone || JSON.stringify(agreed) !== JSON.stringify(ordered(pairs, before)))
        await db.update(connectorLinks).set({ agreed, gone: null }).where(link(theirs.id));
    } else
      await db
        .insert(connectorLinks)
        .values({ connectorId: connector.id, remoteId: theirs.id, entryId: ours.id, agreed });
  };

  const keyHere = (record: HereRecord) =>
    matchValueOf(matchField, record.values[matchField.id], registry, rules.zone);
  const keyThere = (record: RemoteRecord) =>
    matchValueOf(matchField, record.values[matchPair.column], registry, rules.zone);

  // 1. Records already linked.
  const hereById = new Map(here.map((record) => [record.id, record]));
  const thereById = new Map(there.map((record) => [record.id, record]));
  const linkedHere = new Set(links.map((row) => row.entryId));
  const linkedThere = new Set(links.map((row) => row.remoteId));
  const newKeysHere = new Set(here.filter((r) => !linkedHere.has(r.id)).map(keyHere));
  const newKeysThere = new Set(there.filter((r) => !linkedThere.has(r.id)).map(keyThere));
  newKeysHere.delete("");
  newKeysThere.delete("");
  const taken = { here: new Set<string>(), there: new Set<string>() };
  for (const row of links) {
    const ours = hereById.get(row.entryId);
    const theirs = thereById.get(row.remoteId);
    if (ours && theirs) {
      taken.here.add(keyHere(ours));
      taken.there.add(keyThere(theirs));
      await reconcile(ours, theirs, row);
      continue;
    }
    // Deleted on one side and added again there: the one that stayed is met
    // anew, rather than being tied for good to a record that is not coming
    // back.
    const again =
      (ours && newKeysThere.has(keyHere(ours))) || (theirs && newKeysHere.has(keyThere(theirs)));
    if (again) {
      linkedHere.delete(row.entryId);
      linkedThere.delete(row.remoteId);
    }
    if (again || (!ours && !theirs)) {
      if (!preview) await db.delete(connectorLinks).where(link(row.remoteId));
      continue;
    }
    const gone = ours ? "there" : "here";
    if (row.gone === gone) continue;
    result.gone++;
    if (!preview) await db.update(connectorLinks).set({ gone }).where(link(row.remoteId));
  }

  // 2. Records that have never met.
  const met = meet(
    here.filter((record) => !linkedHere.has(record.id)),
    there.filter((record) => !linkedThere.has(record.id)),
    keyHere,
    keyThere,
    taken,
  );
  result.unclear = met.unclear;
  for (const pair of met.pairs) await reconcile(pair.here, pair.there, null);

  for (const theirs of met.onlyThere) {
    if (preview) {
      result.inserted++;
      continue;
    }
    const several = tooMany(theirs);
    const values = Object.fromEntries(
      pairs
        .filter(
          (pair) =>
            pair.direction !== "out" &&
            !several.has(pair.fieldId) &&
            !isEmpty(theirs.values[pair.column]),
        )
        .map((pair) => {
          const value = theirs.values[pair.column];
          const one = linkByField.get(pair.fieldId);
          return [pair.fieldId, one ? one.forHere(value, []) : value];
        }),
    );
    const made = await createRow(scope, values, async (tx, entryId, data) => {
      await tx.insert(connectorLinks).values({
        connectorId: connector.id,
        remoteId: theirs.id,
        entryId,
        agreed: agreedOfNew(pairs, comparedHere(fromStorage(fields, data)), theirs.values, "here"),
      });
    });
    if (made.ok) {
      result.inserted++;
      written.push(made.event);
    } else fail(made.error);
  }

  for (const ours of met.onlyHere) {
    if (preview) {
      result.sentNew++;
      continue;
    }
    const values = Object.fromEntries(
      pairs
        .filter((pair) => pair.direction !== "in" && !isEmpty(ours.values[pair.fieldId]))
        .map((pair) => {
          const value = ours.values[pair.fieldId];
          const one = linkByField.get(pair.fieldId);
          return [pair.column, one ? one.forThere(value, []) : value];
        }),
    );
    const made = await send(() => service.createRecord(config, values));
    if (!made) continue;
    result.sentNew++;
    await db.insert(connectorLinks).values({
      connectorId: connector.id,
      remoteId: made.id,
      entryId: ours.id,
      agreed: agreedOfNew(pairs, ours.values, comparedThere(made.values), "there"),
    });
  }
  return { result, written };
}

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

/** `agreed` in the order `agreedAfter` writes it: jsonb keeps an order of its own. */
function ordered(pairs: TwoWayConfig["fields"], agreed: Agreed): Agreed {
  return Object.fromEntries(
    pairs.flatMap((pair) => {
      const known = agreed[pair.fieldId];
      return known ? [[pair.fieldId, known]] : [];
    }),
  );
}
