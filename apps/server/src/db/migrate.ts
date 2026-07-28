/**
 * SQL migration runner. Hand-written SQL (rather than drizzle-kit) because
 * the entries table needs PARTITION BY and a GENERATED tsvector column.
 *
 * Control migrations run against the control database. Data migrations run
 * against every WORKSPACE SCHEMA, in whichever database that workspace lives
 * in — see db/provision.ts for why a schema is built by replaying migrations
 * rather than from a snapshot.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { env } from "../config";
import { migrateSchema } from "./provision";
import { schemaForWorkspace } from "./routing";

const migrationsRoot = fileURLToPath(new URL("./migrations", import.meta.url));

async function migrateDatabase(url: string, dir: string, label: string): Promise<void> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`CREATE TABLE IF NOT EXISTS _migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`;
    const applied = new Set(
      (await sql`SELECT name FROM _migrations`).map((row) => row.name as string),
    );
    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const body = await readFile(path.join(dir, file), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`INSERT INTO _migrations (name) VALUES (${file})`;
      });
      console.log(`[migrate] ${label}: applied ${file}`);
    }
  } finally {
    await sql.end();
  }
}

/**
 * Control-plane migrations only — what the server runs at boot.
 *
 * Data migrations are deliberately NOT here. Each workspace owns a schema, so
 * migrating them is O(workspaces × migrations): measured on a development
 * database with 242 workspaces it took minutes, and it would grow with every
 * tenant. Boot has to be O(1), so bringing workspace schemas up to date is a
 * deploy step (`pnpm --filter @simitless/server db:migrate`) rather than
 * something a restarting server does while nothing is serving traffic.
 *
 * A new workspace gets its schema at creation, already at the current
 * revision, so the deploy step only ever has work to do for schemas that
 * predate a release.
 */
export async function migrateControl(): Promise<void> {
  await migrateDatabase(env.CONTROL_DATABASE_URL, path.join(migrationsRoot, "control"), "control");
}

/** Every workspace and the data-plane URL its schema lives in. */
async function migrationTargets(): Promise<{ workspaceId: string; url: string }[]> {
  const control = postgres(env.CONTROL_DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const rows = await control<{ id: string; database_url: string | null }[]>`
      SELECT w.id, d.database_url
      FROM workspaces w
      LEFT JOIN workspace_databases d ON d.workspace_id = w.id
    `;
    return rows.map((row) => ({
      workspaceId: row.id,
      url: row.database_url ?? env.DATA_DATABASE_URL,
    }));
  } finally {
    await control.end();
  }
}

/**
 * Control migrations, then every workspace schema. The deploy step.
 *
 * Schemas are migrated a few at a time rather than one after another: they are
 * independent, and serially this is the slowest part of a release by a wide
 * margin. The concurrency is small on purpose — a migration takes an ACCESS
 * EXCLUSIVE lock on the tables it touches, and running hundreds at once would
 * simply move the bottleneck to the connection limit.
 */
export async function migrateAll(concurrency = 8): Promise<void> {
  await migrateControl();

  const targets = await migrationTargets();
  let next = 0;
  let failed = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, targets.length) }, async () => {
      while (next < targets.length) {
        const target = targets[next++]!;
        try {
          await migrateSchema(target.url, schemaForWorkspace(target.workspaceId));
        } catch (error) {
          // One tenant's failure must not abandon the rest — but it must be
          // loud, and the process must not exit 0 pretending all is well.
          failed++;
          console.error(`[migrate] ${target.workspaceId} failed:`, error);
        }
      }
    }),
  );
  console.log(`[migrate] data: ${targets.length - failed}/${targets.length} workspace schema(s)`);
  if (failed > 0) throw new Error(`${failed} workspace schema(s) failed to migrate`);
}

// Run directly: `pnpm --filter @simitless/server db:migrate`
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  migrateAll()
    .then(() => {
      console.log("[migrate] done");
      process.exit(0);
    })
    .catch((error) => {
      console.error("[migrate] failed:", error);
      process.exit(1);
    });
}
