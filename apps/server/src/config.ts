import { fileURLToPath } from "node:url";
import { z } from "zod";

// Load the repo-root .env in development (no-op if absent; prod uses real env vars).
try {
  process.loadEnvFile(fileURLToPath(new URL("../../../.env", import.meta.url)));
} catch {
  /* no .env file — fine */
}

const envSchema = z.object({
  PORT: z.coerce.number().default(3001),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  CONTROL_DATABASE_URL: z
    .string()
    .default("postgres://simitless:simitless@localhost:5432/simitless_control"),
  DATA_DATABASE_URL: z
    .string()
    .default("postgres://simitless:simitless@localhost:5432/simitless_data"),
});

export const env = envSchema.parse(process.env);
