/**
 * SQL migration runner. Hand-written SQL (rather than drizzle-kit) because
 * the entries table needs PARTITION BY and a GENERATED tsvector column.
 *
 * Control migrations run against the control database; data migrations run
 * against the default shared data database AND every dedicated workspace
 * database registered in workspace_databases.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { env } from "../config";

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

export async function migrateAll(): Promise<void> {
  await migrateDatabase(env.CONTROL_DATABASE_URL, path.join(migrationsRoot, "control"), "control");

  // Collect every data-plane URL: the shared default + dedicated databases.
  const urls = new Set<string>([env.DATA_DATABASE_URL]);
  const control = postgres(env.CONTROL_DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const rows = await control`
      SELECT DISTINCT database_url FROM workspace_databases WHERE database_url IS NOT NULL
    `;
    for (const row of rows) urls.add(row.database_url as string);
  } finally {
    await control.end();
  }

  let index = 0;
  for (const url of urls) {
    await migrateDatabase(url, path.join(migrationsRoot, "data"), `data[${index++}]`);
  }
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
