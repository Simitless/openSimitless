import { controlSchema } from "@simitless/core";
import type { PluginManifest, PluginRegistry } from "@simitless/plugin-sdk";
import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "./auth/appAccess";
import { requireCapability, requireUser, requireWorkspaceMember } from "./auth/session";
import { controlDb, controlSql } from "./db/control";
import { type EntitlementsProvider, setEntitlementsProvider } from "./modules/entitlements";
import {
  setMarketplaceCommerceLookup,
  setMarketplaceInstallGate,
} from "./modules/marketplaceHooks";

/**
 * What a commercial module's `commercialRoutes` receives: enough of the
 * host to add authenticated routes and its own control-plane tables
 * without importing server internals (the commercial repo only links the
 * plugin SDK). Deliberately a narrow, hand-picked surface — everything on
 * it is something the open server already exposes to its own routes.
 */
export interface CommercialServerContext {
  app: FastifyInstance;
  /** Drizzle handle + raw client (DDL) for the control database. */
  controlDb: typeof controlDb;
  controlSql: typeof controlSql;
  controlSchema: typeof controlSchema;
  guards: {
    requireUser: typeof requireUser;
    requireWorkspaceMember: typeof requireWorkspaceMember;
    requireAppAccess: typeof requireAppAccess;
    requireCapability: typeof requireCapability;
  };
  marketplace: {
    setInstallGate: typeof setMarketplaceInstallGate;
    setCommerceLookup: typeof setMarketplaceCommerceLookup;
  };
  /**
   * How a paid build answers "what does this workspace's plan allow".
   *
   * The open platform enforces the limits — the routes that must refuse are
   * here, and a layer that cannot see them cannot gate them — while what a
   * subscription grants is a fact only the commercial build has. Registering
   * a provider is how the two meet. Without one, the open build reads
   * `PLAN_LIMITS` and behaves exactly as it always has.
   */
  entitlements: {
    setProvider: (provider: EntitlementsProvider | null) => void;
  };
}

interface CommercialServerModule {
  default?: PluginManifest | PluginManifest[];
  commercialServerPlugins?: PluginManifest[];
  /** B29 P2: a pro build may also register routes (marketplace billing…). */
  commercialRoutes?: (context: CommercialServerContext) => Promise<void>;
}

async function importCommercialModule(modulePath: string): Promise<CommercialServerModule> {
  try {
    return (await import(modulePath)) as CommercialServerModule;
  } catch (error) {
    console.error(`[commercial] failed to load ${modulePath}:`, error);
    throw new Error(
      `SIMITLESS_COMMERCIAL_SERVER is set to "${modulePath}" but it failed to load — refusing to boot as the open build. Fix the module path/exports or unset the variable.`,
    );
  }
}

/**
 * Commercial server extension point (M47). The open build is a no-op. A pro
 * build sets `SIMITLESS_COMMERCIAL_SERVER` to a module path whose default
 * export is a PluginManifest (or an array of them) — extra field types,
 * exporters, workflow actions… — loaded and registered at boot without
 * forking the platform. Server code runs under tsx (no bundler), so this
 * uses a dynamic import rather than a build-time alias.
 */
export async function loadCommercialPlugins(registry: PluginRegistry): Promise<void> {
  const modulePath = process.env.SIMITLESS_COMMERCIAL_SERVER;
  if (!modulePath) return;
  // The env var is set, so the operator intends a PRO build. If loading fails
  // we must NOT silently fall back to the open build — that would boot with
  // quota/billing/enforcement plugins absent. Abort boot instead (fail-closed).
  const mod = await importCommercialModule(modulePath);
  const manifests = mod.commercialServerPlugins ?? mod.default ?? [];
  for (const manifest of Array.isArray(manifests) ? manifests : [manifests]) {
    registry.register(manifest);
  }
  console.log(`[commercial] loaded server plugins from ${modulePath}`);
}

/**
 * B29 P2: the same module may export `commercialRoutes` — called after the
 * open routes are registered, with the narrow host context above. This is
 * how marketplace billing (closed repo) adds its price/checkout/webhook
 * routes and registers the install gate, without the open repo carrying
 * any payment code.
 */
export async function loadCommercialRoutes(app: FastifyInstance): Promise<void> {
  const modulePath = process.env.SIMITLESS_COMMERCIAL_SERVER;
  if (!modulePath) return;
  const mod = await importCommercialModule(modulePath);
  if (!mod.commercialRoutes) return;
  await mod.commercialRoutes({
    app,
    controlDb,
    controlSql,
    controlSchema,
    guards: { requireUser, requireWorkspaceMember, requireAppAccess, requireCapability },
    marketplace: {
      setInstallGate: setMarketplaceInstallGate,
      setCommerceLookup: setMarketplaceCommerceLookup,
    },
    entitlements: { setProvider: setEntitlementsProvider },
  });
  console.log(`[commercial] registered commercial routes from ${modulePath}`);
}
