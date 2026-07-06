import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { controlSchema } from "@simitless/core";
import { env } from "../config";

/** Raw client + Drizzle handle for the (single, shared) control-plane database. */
export const controlSql = postgres(env.CONTROL_DATABASE_URL, { onnotice: () => {} });
export const controlDb = drizzle(controlSql, { schema: controlSchema });
