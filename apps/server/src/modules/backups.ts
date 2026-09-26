import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { controlSchema, dataSchema, type StoredData, type StoredI18n } from "@simitless/core";
import { AwsClient } from "aws4fetch";
import { Cron } from "croner";
import { and, desc, eq, inArray } from "drizzle-orm";
import { strToU8, unzipSync, zipSync } from "fflate";
import { env } from "../config";
import { controlDb } from "../db/control";
import { type DataDb, dataDbForWorkspace } from "../db/routing";
import { buildAppDefinition } from "./appBundle";
import { entryTableFor } from "./entries/entryTable";
import { tableTypeIdsOfApp } from "./entries/typeScope";
import { runExclusive } from "./jobLock";

const { workspaceBackups } = controlSchema;
const { applications } = dataSchema;

/**
 * Scheduled workspace backups & restore.
 *
 * A snapshot is one zip per workspace: `manifest.json` plus one
 * `apps/<appId>.json` per application holding the portable definition
 * (modules/appBundle) and every entry row (data + i18n + lineage). Uploaded
 * files are NOT copied — they already live in durable storage (S3 or
 * UPLOADS_DIR) and restore happens into the same workspace, so stored URLs
 * keep resolving; the manifest lists the referenced file names so an
 * operator can archive them alongside if needed.
 *
 * Scheduling is opt-in via env, like retention: BACKUP_KEEP_DAILY > 0 arms
 * a nightly sweep over every workspace, and rotation keeps the newest N
 * snapshots plus the newest snapshot of each of the last M ISO weeks
 * (BACKUP_KEEP_WEEKLY). The manual "back up now" button always works and
 * its snapshots join the same catalog (and the same rotation).
 */

// ---------------------------------------------------------------------------
// Storage: zip archives under BACKUPS_DIR (local) or backups/ keys (S3).
// Deliberately separate from the uploads driver — backups must never be
// reachable through the public /files routes.
// ---------------------------------------------------------------------------

export const backupsRoot = path.resolve(env.BACKUPS_DIR);

interface BackupStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

const localStore: BackupStore = {
  async put(key, bytes) {
    const file = path.join(backupsRoot, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  },
  async get(key) {
    return readFile(path.join(backupsRoot, key));
  },
  async remove(key) {
    await rm(path.join(backupsRoot, key), { force: true });
  },
};

function s3Store(): BackupStore {
  const client = new AwsClient({
    accessKeyId: env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "",
    region: env.S3_REGION,
    service: "s3",
  });
  const endpoint = (env.S3_ENDPOINT ?? "https://s3.amazonaws.com").replace(/\/$/, "");
  const objectUrl = (key: string) => `${endpoint}/${env.S3_BUCKET}/backups/${key}`;
  const check = async (response: Response, verb: string) => {
    if (!response.ok)
      throw new Error(`S3 ${verb} failed: ${response.status} ${await response.text()}`);
    return response;
  };
  return {
    async put(key, bytes) {
      await check(
        await client.fetch(objectUrl(key), {
          method: "PUT",
          headers: {
            "Content-Type": "application/zip",
            "Content-Length": String(bytes.byteLength),
          },
          body: bytes,
        }),
        "PUT",
      );
    },
    async get(key) {
      const response = await check(await client.fetch(objectUrl(key)), "GET");
      return Buffer.from(await response.arrayBuffer());
    },
    async remove(key) {
      await check(await client.fetch(objectUrl(key), { method: "DELETE" }), "DELETE");
    },
  };
}

export const backupStore: BackupStore = env.S3_BUCKET ? s3Store() : localStore;

// ---------------------------------------------------------------------------
// Snapshot format
// ---------------------------------------------------------------------------

/** One entry row as stored in the snapshot (workspace/app ids are contextual). */
export interface SnapshotEntry {
  id: string;
  typeId: string;
  parentId: string | null;
  /**
   * Stored form (keyed by storage key), matching the row. The snapshot ships
   * the app definition beside it, and every field there carries its
   * `storageKey`, so a restore has what it needs to read or remap these
   * without a second source of truth.
   */
  data: StoredData;
  i18n: StoredI18n;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SnapshotApp {
  /** The portable definition; restore re-validates it with definitionSchema. */
  definition: unknown;
  entries: SnapshotEntry[];
}

/**
 * Stored-file keys referenced by entry data, relative to the workspace.
 *
 * A path rather than a name since uploads are foldered (`<appId>/<typeId>/…`);
 * it goes in the manifest as a record of what the snapshot's rows point at,
 * which is what tells a restore whether the objects are still there.
 */
export function referencedFiles(workspaceId: string, rows: { data: unknown }[]): string[] {
  const prefixes = [`/files/${workspaceId}/`, `/api/workspaces/${workspaceId}/files/`];
  const names = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value === null || typeof value !== "object") return;
    const url = (value as { url?: unknown }).url;
    if (typeof url === "string") {
      for (const prefix of prefixes) {
        if (url.startsWith(prefix)) names.add(decodeURIComponent(url.slice(prefix.length)));
      }
    }
    Object.values(value as Record<string, unknown>).forEach(visit);
  };
  for (const row of rows) visit(row.data);
  return [...names].sort();
}

export async function buildWorkspaceSnapshot(
  db: DataDb,
  workspaceId: string,
  takenAt: Date,
): Promise<{ zip: Uint8Array; appCount: number; entryCount: number }> {
  const apps = await db
    .select({ id: applications.id, name: applications.name, slug: applications.slug })
    .from(applications)
    .where(eq(applications.workspaceId, workspaceId));

  const zipInput: Record<string, Uint8Array> = {};
  const manifestApps: { id: string; name: string; slug: string; entryCount: number }[] = [];
  const files = new Set<string>();
  let entryCount = 0;

  for (const app of apps) {
    const built = await buildAppDefinition(db, workspaceId, app.id);
    if (!built) continue;
    // One read per table of the app. `type_id` is no longer a column, so the
    // snapshot carries the type each batch came from — restore still writes it
    // back per type, and an older snapshot reads identically.
    const rows: (Omit<SnapshotEntry, "createdAt" | "updatedAt"> & {
      createdAt: Date;
      updatedAt: Date;
    })[] = [];
    for (const typeId of await tableTypeIdsOfApp(db, workspaceId, app.id)) {
      const table = entryTableFor(typeId);
      const batch = await db
        .select({
          id: table.id,
          parentId: table.parentId,
          data: table.data,
          i18n: table.i18n,
          createdBy: table.createdBy,
          updatedBy: table.updatedBy,
          createdAt: table.createdAt,
          updatedAt: table.updatedAt,
        })
        .from(table)
        .where(and(eq(table.workspaceId, workspaceId), eq(table.appId, app.id)));
      for (const row of batch) rows.push({ ...row, typeId });
    }
    const snapshotEntries: SnapshotEntry[] = rows.map((row) => ({
      ...row,
      data: row.data,
      i18n: row.i18n,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
    for (const name of referencedFiles(workspaceId, rows)) files.add(name);
    entryCount += snapshotEntries.length;
    manifestApps.push({ ...app, entryCount: snapshotEntries.length });
    const bundle: SnapshotApp = { definition: built.definition, entries: snapshotEntries };
    zipInput[`apps/${app.id}.json`] = strToU8(JSON.stringify(bundle));
  }

  zipInput["manifest.json"] = strToU8(
    JSON.stringify(
      {
        version: 1,
        workspaceId,
        takenAt: takenAt.toISOString(),
        apps: manifestApps,
        files: [...files].sort(),
      },
      null,
      2,
    ),
  );
  return { zip: zipSync(zipInput, { level: 6 }), appCount: manifestApps.length, entryCount };
}

export interface SnapshotManifest {
  version: number;
  workspaceId: string;
  takenAt: string;
  apps: { id: string; name: string; slug: string; entryCount: number }[];
  files: string[];
}

/** The archive's manifest (what the restore picker lists). */
export function readSnapshotManifest(zipBytes: Uint8Array): SnapshotManifest | null {
  const unzipped = unzipSync(zipBytes, { filter: (file) => file.name === "manifest.json" });
  const bytes = unzipped["manifest.json"];
  if (!bytes) return null;
  return JSON.parse(Buffer.from(bytes).toString("utf8")) as SnapshotManifest;
}

/** Read one app's bundle back out of a snapshot archive. */
export function readSnapshotApp(zipBytes: Uint8Array, appId: string): SnapshotApp | null {
  // Member names are our own (`apps/<typed id>.json`) — no traversal risk.
  const unzipped = unzipSync(zipBytes, {
    filter: (file) => file.name === `apps/${appId}.json`,
  });
  const bytes = unzipped[`apps/${appId}.json`];
  if (!bytes) return null;
  return JSON.parse(Buffer.from(bytes).toString("utf8")) as SnapshotApp;
}

// ---------------------------------------------------------------------------
// Rotation: keep the newest N snapshots + the newest of each of the last M
// ISO weeks among the older ones. Pure, so it is unit-testable.
// ---------------------------------------------------------------------------

/** ISO week key, e.g. "2026-W31" (weeks start Monday, per ISO 8601). */
export function isoWeekOf(date: Date): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  // Shift to the Thursday of this week; its year is the ISO year.
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(utc.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((utc.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Which backups rotation should delete, given the keep policy. */
export function rotationDrop<T extends { id: string; takenAt: Date }>(
  backups: T[],
  keepDaily: number,
  keepWeekly: number,
): T[] {
  const sorted = [...backups].sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime());
  const keep = new Set(sorted.slice(0, Math.max(0, keepDaily)).map((backup) => backup.id));
  // Among the older ones: the newest snapshot of each of the M most recent weeks.
  const byWeek = new Map<string, T>();
  for (const backup of sorted.slice(Math.max(0, keepDaily))) {
    const week = isoWeekOf(backup.takenAt);
    if (!byWeek.has(week)) byWeek.set(week, backup); // sorted desc → first is newest
  }
  for (const backup of [...byWeek.values()].slice(0, Math.max(0, keepWeekly))) keep.add(backup.id);
  return sorted.filter((backup) => !keep.has(backup.id));
}

// ---------------------------------------------------------------------------
// Taking backups
// ---------------------------------------------------------------------------

export async function takeWorkspaceBackup(
  workspaceId: string,
  trigger: "scheduled" | "manual",
  now = new Date(),
): Promise<typeof workspaceBackups.$inferSelect> {
  try {
    const { db } = await dataDbForWorkspace(workspaceId);
    const snapshot = await buildWorkspaceSnapshot(db, workspaceId, now);
    const stamp = now
      .toISOString()
      .replaceAll(":", "-")
      .replace(/\.\d+Z$/, "Z");
    const key = `${workspaceId}/${stamp}.zip`;
    await backupStore.put(key, snapshot.zip);
    const [row] = await controlDb
      .insert(workspaceBackups)
      .values({
        workspaceId,
        status: "ok",
        trigger,
        location: key,
        bytes: snapshot.zip.byteLength,
        appCount: snapshot.appCount,
        entryCount: snapshot.entryCount,
        takenAt: now,
      })
      .returning();
    if (!row) throw new Error("insert returned no row");
    return row;
  } catch (error) {
    const [row] = await controlDb
      .insert(workspaceBackups)
      .values({
        workspaceId,
        status: "error",
        trigger,
        error: error instanceof Error ? error.message : String(error),
        takenAt: now,
      })
      .returning();
    if (!row) throw error;
    return row;
  }
}

/** Apply the keep policy to one workspace's catalog (archives + rows). */
export async function rotateWorkspaceBackups(workspaceId: string): Promise<number> {
  if (env.BACKUP_KEEP_DAILY <= 0) return 0; // no policy configured — keep everything
  const rows = await controlDb
    .select({
      id: workspaceBackups.id,
      takenAt: workspaceBackups.takenAt,
      location: workspaceBackups.location,
      status: workspaceBackups.status,
    })
    .from(workspaceBackups)
    .where(eq(workspaceBackups.workspaceId, workspaceId));
  const drop = rotationDrop(
    rows.filter((row) => row.status === "ok"),
    env.BACKUP_KEEP_DAILY,
    env.BACKUP_KEEP_WEEKLY,
  );
  // Failed attempts have no archive; keep only the newest few as evidence.
  const errors = rows
    .filter((row) => row.status === "error")
    .sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime())
    .slice(10);
  for (const row of drop) if (row.location) await backupStore.remove(row.location);
  const goneIds = [...drop, ...errors].map((row) => row.id);
  if (goneIds.length > 0)
    await controlDb.delete(workspaceBackups).where(inArray(workspaceBackups.id, goneIds));
  return drop.length;
}

export async function runBackupSweep(now = new Date()): Promise<{
  ok: number;
  failed: number;
  rotated: number;
}> {
  const allWorkspaces = await controlDb
    .select({ id: controlSchema.workspaces.id })
    .from(controlSchema.workspaces)
    .orderBy(desc(controlSchema.workspaces.createdAt));
  let ok = 0;
  let failed = 0;
  let rotated = 0;
  for (const workspace of allWorkspaces) {
    const row = await takeWorkspaceBackup(workspace.id, "scheduled", now);
    if (row.status === "ok") ok++;
    else failed++;
    rotated += await rotateWorkspaceBackups(workspace.id);
  }
  return { ok, failed, rotated };
}

let job: Cron | null = null;

/** Arm the nightly sweep (03:40, before the 04:22 retention pass). */
export function startBackups(): void {
  if (env.BACKUP_KEEP_DAILY <= 0) return;
  job = new Cron("40 3 * * *", async () => {
    try {
      // Every instance arms this; only one should zip every workspace.
      const run = await runExclusive("backups", () => runBackupSweep());
      if (!run.ran) return;
      const { ok, failed, rotated } = run.value;
      console.log(`[backups] swept: ${ok} ok, ${failed} failed, ${rotated} rotated out`);
    } catch (error) {
      console.error("[backups] sweep failed:", error);
    }
  });
  console.log(
    `[backups] nightly sweep armed (keep ${env.BACKUP_KEEP_DAILY} daily + ${env.BACKUP_KEEP_WEEKLY} weekly)`,
  );
}

export function stopBackups(): void {
  job?.stop();
  job = null;
}
