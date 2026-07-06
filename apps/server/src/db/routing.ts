/**
 * Data-plane routing.
 *
 * Every workspace's app data lives in *some* Postgres database. By default
 * that is the shared data database (DATA_DATABASE_URL); a row in the
 * control-plane `workspace_databases` table with a non-null database_url
 * points a workspace at dedicated hardware instead. All data-plane access
 * goes through dataDbForWorkspace() so the rest of the codebase never has
 * to know which database a workspace lives in.
 */
import { eq } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import { controlSchema, dataSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "./control";

export type DataDb = PostgresJsDatabase<typeof dataSchema>;

export interface DataConnection {
  sql: Sql;
  db: DataDb;
}

const connections = new Map<string, DataConnection>();

export function dataConnectionFor(url: string): DataConnection {
  let connection = connections.get(url);
  if (!connection) {
    const sql = postgres(url, { onnotice: () => {} });
    connection = { sql, db: drizzle(sql, { schema: dataSchema }) };
    connections.set(url, connection);
  }
  return connection;
}

export async function dataDbForWorkspace(workspaceId: string): Promise<DataConnection> {
  const rows = await controlDb
    .select({ databaseUrl: controlSchema.workspaceDatabases.databaseUrl })
    .from(controlSchema.workspaceDatabases)
    .where(eq(controlSchema.workspaceDatabases.workspaceId, workspaceId))
    .limit(1);
  return dataConnectionFor(rows[0]?.databaseUrl ?? env.DATA_DATABASE_URL);
}

/** Every distinct data-plane URL currently in use (for migrations, shutdown). */
export async function allDataDatabaseUrls(): Promise<string[]> {
  const rows = await controlDb
    .select({ databaseUrl: controlSchema.workspaceDatabases.databaseUrl })
    .from(controlSchema.workspaceDatabases);
  const urls = new Set<string>([env.DATA_DATABASE_URL]);
  for (const row of rows) if (row.databaseUrl) urls.add(row.databaseUrl);
  return [...urls];
}

export async function closeDataConnections(): Promise<void> {
  await Promise.all([...connections.values()].map((c) => c.sql.end()));
  connections.clear();
}
