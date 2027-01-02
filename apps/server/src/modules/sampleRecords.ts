import { dataSchema } from "@simitless/core";
import { instantToWall, type PluginRegistry } from "@simitless/plugin-sdk";
import { and, eq } from "drizzle-orm";
import type { DataDb } from "../db/routing";
import type { SampleEntry } from "./appBundle";
import { entryTableFor } from "./entries/entryTable";
import { normalizeImportedData } from "./entries/importValues";
import { prepareEntryData } from "./entries/prepare";
import { recalculateRecord } from "./entries/recalculate";
import { applySequences } from "./entries/sequence";
import { toStorage } from "./entries/storageEncoding";
import type { FieldRow } from "./entries/validate";
import { rebuildEntryLinks } from "./entryLinks";

const { types } = dataSchema;

/**
 * Example records a template comes with (B175).
 *
 * A demonstration of sales dated last spring is a demonstration of everything
 * being late, so a date is written as its distance from the day the app is
 * made: `@today`, `@today-30`, `@today+2T09:30`, and `@month-1` for the month
 * alone. `@me` is whoever makes it, which is how a view of "mine" has
 * something in it.
 *
 * Only a whole value is one of these. "See @today" is a sentence.
 */
export function resolveSampleValue(
  value: unknown,
  at: { now: Date; zone: string; userId: string },
): unknown {
  if (Array.isArray(value)) return value.map((item) => resolveSampleValue(item, at));
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolveSampleValue(item, at)]),
    );
  if (typeof value !== "string" || !value.startsWith("@")) return value;
  if (value === "@me") return at.userId;
  const day = /^@today([+-]\d{1,4})?(T\d{2}:\d{2})?$/.exec(value);
  const month = /^@month([+-]\d{1,3})?$/.exec(value);
  if (!day && !month) return value;
  // The calendar of whoever makes the app, then plain arithmetic on its days:
  // adding hours to an instant loses one when the clocks change.
  const [y = 0, m = 1, d = 1] = instantToWall(at.now, at.zone).slice(0, 10).split("-").map(Number);
  if (month) {
    return new Date(Date.UTC(y, m - 1 + Number(month[1] ?? 0), 1)).toISOString().slice(0, 7);
  }
  const date = new Date(Date.UTC(y, m - 1, d + Number(day?.[1] ?? 0))).toISOString().slice(0, 10);
  return `${date}${day?.[2] ?? ""}`;
}

/** A formula over a formula over a formula; as far as a write carries one too (recompute.ts). */
const MAX_ROUNDS = 4;

/**
 * Store them, through the same hooks as any other record. A value its field
 * refuses is left out rather than costing the app that was just made.
 */
export async function insertSampleRecords(
  db: DataDb,
  registry: PluginRegistry,
  target: { workspaceId: string; appId: string; userId: string; zone: string; now?: Date },
  entries: SampleEntry[],
): Promise<number> {
  if (entries.length === 0) return 0;
  const { workspaceId, appId, userId, zone } = target;
  const now = target.now ?? new Date();
  const rows = await db
    .select({
      id: types.id,
      parentId: types.parentId,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
  const fieldsByType = new Map<string, FieldRow[]>();
  for (const { parentId, ...field } of rows)
    if (parentId) fieldsByType.set(parentId, [...(fieldsByType.get(parentId) ?? []), field]);

  const byType = new Map<string, Record<string, unknown>[]>();
  for (const [index, entry] of entries.entries()) {
    const fields = fieldsByType.get(entry.typeId) ?? [];
    const resolved = resolveSampleValue(entry.data, { now, zone, userId });
    const vetted = normalizeImportedData(
      fields,
      resolved as Record<string, unknown>,
      registry,
      "drop",
      zone,
    );
    const data = prepareEntryData(fields, vetted.data, registry, {
      isCreate: true,
      actorId: userId,
      now,
      zone,
      workspaceZone: zone,
    });
    await applySequences(workspaceId, fields, data, { parentId: entry.parentId });
    // A moment apart, so that they are listed in the order they were written.
    const createdAt = new Date(now.getTime() - index * 1000);
    byType.set(entry.typeId, [
      ...(byType.get(entry.typeId) ?? []),
      {
        id: entry.id,
        workspaceId,
        appId,
        parentId: entry.parentId,
        data: toStorage(fields, data),
        i18n: {},
        createdBy: userId,
        createdAt,
        updatedAt: createdAt,
      },
    ]);
  }
  for (const [typeId, typeRows] of byType)
    await db.insert(entryTableFor(typeId)).values(typeRows as never);
  await rebuildEntryLinks(db, workspaceId, appId);

  // What a formula reads in other records is there only now.
  const computed = entries.filter((entry) =>
    fieldsByType.get(entry.typeId)?.some((field) => field.kind === "calculation"),
  );
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let moved = false;
    for (const entry of computed) {
      const outcome = await recalculateRecord(db, registry, {
        workspaceId,
        appId,
        typeId: entry.typeId,
        entryId: entry.id,
        fields: fieldsByType.get(entry.typeId) ?? [],
        evenIssued: true,
      });
      if (outcome === "written") moved = true;
    }
    if (!moved) break;
  }
  return entries.length;
}
