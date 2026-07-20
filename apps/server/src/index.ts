import { buildApp } from "./app";
import { env } from "./config";
import { controlSql } from "./db/control";
import { migrateAll } from "./db/migrate";
import { closeDataConnections } from "./db/routing";
import { startWorkflowScheduler, stopWorkflowScheduler } from "./modules/workflows/scheduler";

async function main() {
  if (env.SENTRY_DSN) {
    const Sentry = await import("@sentry/node");
    Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV });
  }

  await migrateAll();

  const app = await buildApp();
  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  startWorkflowScheduler();

  const shutdown = async () => {
    stopWorkflowScheduler();
    await app.close();
    await closeDataConnections();
    await controlSql.end();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
