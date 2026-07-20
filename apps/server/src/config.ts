import { fileURLToPath } from "node:url";
import { z } from "zod";

// Load the repo-root .env in development (no-op if absent; prod uses real env vars).
try {
  process.loadEnvFile(fileURLToPath(new URL("../../../.env", import.meta.url)));
} catch {
  /* no .env file — fine */
}

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(3001),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  CONTROL_DATABASE_URL: z
    .string()
    .default("postgres://simitless:simitless@localhost:5433/simitless_control"),
  DATA_DATABASE_URL: z
    .string()
    .default("postgres://simitless:simitless@localhost:5433/simitless_data"),
  BETTER_AUTH_URL: z.string().default("http://localhost:3001"),
  BETTER_AUTH_SECRET: z.string().default("dev-only-secret-change-me"),
  /** Public URL of the web app, used in email links. */
  WEB_URL: z.string().default("http://localhost:5173"),
  /** smtp://user:pass@host:587 — unset means emails are logged, not sent. */
  SMTP_URL: z.string().optional(),
  EMAIL_FROM: z.string().default("Simitless <no-reply@localhost>"),
  /** Local storage driver root (S3 driver later). */
  UPLOADS_DIR: z.string().default("./uploads"),
});

export const env = envSchema.parse(process.env);

if (env.NODE_ENV === "production" && env.BETTER_AUTH_SECRET === "dev-only-secret-change-me") {
  throw new Error("BETTER_AUTH_SECRET must be set in production");
}
