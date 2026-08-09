import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { controlSchema } from "@simitless/core";
import { env } from "../config";

/** Raw client + Drizzle handle for the (single, shared) control-plane database. */
export const controlSql = postgres(env.CONTROL_DATABASE_URL, {
  onnotice: () => {},
  // Sized against the database's `max_connections`, not just this process:
  // every instance behind a load balancer draws on the same ceiling.
  max: env.DB_CONTROL_POOL_MAX,
});
export const controlDb = drizzle(controlSql, { schema: controlSchema });
