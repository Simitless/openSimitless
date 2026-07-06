import { buildApp } from "./app";
import { ensureDevUser } from "./auth";
import { env } from "./config";
import { controlSql } from "./db/control";
import { migrateAll } from "./db/migrate";
import { closeDataConnections } from "./db/routing";

async function main() {
  await migrateAll();
  await ensureDevUser();

  const app = await buildApp();
  await app.listen({ port: env.PORT, host: "0.0.0.0" });

  const shutdown = async () => {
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
