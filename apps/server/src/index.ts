import { buildApp } from "./app";
import { loadCommercialPlugins, loadCommercialRoutes } from "./commercial";
import { env } from "./config";
import { controlSql } from "./db/control";
import { migrateControl } from "./db/migrate";
import { closeDataConnections } from "./db/routing";
import { logAiProvisioning } from "./modules/ai/provisioning";
import { logReadiness } from "./modules/readinessNow";
import { startBackups, stopBackups } from "./modules/backups";
import { startConnectorScheduler, stopConnectorScheduler } from "./modules/connectors/scheduler";
import { startDomainRecheck, stopDomainRecheck } from "./modules/domains";
import { startUpdateCheck, stopUpdateCheck } from "./modules/updateCheck";
import { startDormancy, stopDormancy } from "./modules/dormancy";
import { startEgressFlush, stopEgressFlush } from "./modules/egress";
import { startEventFanout, stopEventFanout } from "./modules/eventFanout";
import { beginDraining, closeReadiness } from "./modules/lifecycle";
import { startReaper, stopReaper } from "./modules/reaper";
import { startRetention, stopRetention } from "./modules/retention";
import { startWorkflowScheduler, stopWorkflowScheduler } from "./modules/workflows/scheduler";
import { registry } from "./plugins";

async function main() {
  if (env.SENTRY_DSN) {
    const Sentry = await import("@sentry/node");
    Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV });
  }
  if (env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    // OpenTelemetry traces (M20b): auto-instruments http/fastify/pg.
    const { NodeSDK } = await import("@opentelemetry/sdk-node");
    const { OTLPTraceExporter } = await import("@opentelemetry/exporter-trace-otlp-http");
    const { getNodeAutoInstrumentations } = await import(
      "@opentelemetry/auto-instrumentations-node"
    );
    const sdk = new NodeSDK({
      serviceName: "simitless-server",
      traceExporter: new OTLPTraceExporter({ url: env.OTEL_EXPORTER_OTLP_ENDPOINT }),
      instrumentations: [getNodeAutoInstrumentations()],
    });
    sdk.start();
    process.on("beforeExit", () => void sdk.shutdown().catch(() => {}));
  }

  // Control plane only. Workspace schemas are migrated by the deploy step
  // (`db:migrate`), because doing it here would make boot time grow with the
  // number of tenants — see db/migrate.ts.
  await migrateControl();
  await loadCommercialPlugins(registry);
  // Said out loud at boot rather than left to be discovered: whether this
  // deployment provides AI at all, and on whose rate card its spend is
  // metered. Both are things an operator can be wrong about for months.
  logAiProvisioning();

  const app = await buildApp();
  // B29 P2: after the open routes — a pro build may add its own (billing).
  await loadCommercialRoutes(app);
  // The same posture for the settings LAUNCH.md §2 calls invisible when wrong:
  // no SMTP means invitations are logged rather than delivered, and an unset
  // quota means unbounded — neither of which errors. After the commercial
  // routes, because one of the checks is whether the install gate they
  // register is present.
  logReadiness();
  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  startWorkflowScheduler();
  startConnectorScheduler();
  startRetention();
  startDormancy();
  startBackups();
  startDomainRecheck();
  // B151 — returns at once, having scheduled nothing, unless UPDATE_CHECK is on.
  startUpdateCheck();
  startReaper();
  startEgressFlush();
  // B45 — with Redis configured, realtime events reach every instance's
  // sockets, matching the lock stores that already share state through it.
  if (env.REDIS_URL) startEventFanout(env.REDIS_URL);

  let shuttingDown = false;
  const shutdown = async () => {
    // SIGINT then SIGTERM (a Ctrl-C under a supervisor) must not close every
    // pool twice.
    if (shuttingDown) return;
    shuttingDown = true;
    // First, before anything closes: stop being "ready", and give whatever
    // probes readiness the window to notice. Requests keep being served
    // throughout — draining is about where the *next* one goes.
    beginDraining();
    if (env.SHUTDOWN_DRAIN_MS > 0)
      await new Promise((resolve) => setTimeout(resolve, env.SHUTDOWN_DRAIN_MS));
    // Before `app.close()`: the buffered counts belong to responses already
    // sent, and an orderly shutdown should not be the thing that loses them.
    await stopEgressFlush();
    stopWorkflowScheduler();
    stopConnectorScheduler();
    stopRetention();
    stopDormancy();
    stopBackups();
    stopDomainRecheck();
    stopUpdateCheck();
    stopReaper();
    await stopEventFanout();
    await closeReadiness();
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
