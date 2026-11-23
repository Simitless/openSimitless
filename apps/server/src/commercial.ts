import { CAPABILITY_KEYS, type CapabilityKey, controlSchema } from "@simitless/core";
import type { PluginManifest, PluginRegistry } from "@simitless/plugin-sdk";
import {
  COMMERCIAL_CONTRACT_VERSION,
  type CommercialServerModuleExports,
  type CommercialServerContext as ContractContext,
  commercialContractMismatch,
} from "@simitless/plugin-sdk/commercial";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { requireAppAccess } from "./auth/appAccess";
import { requirePlatformAdmin } from "./auth/requirePlatformAdmin";
import { requireCapability, requireUser, requireWorkspaceMember } from "./auth/session";
import { controlDb, controlSql } from "./db/control";
import { setEntitlementsProvider } from "./modules/entitlements";
import {
  getListing,
  listingOfApp,
  settleCommerceState,
  sourceListingOf,
} from "./modules/marketplaceCommerce";
import {
  setMarketplaceCommerceLookup,
  setMarketplaceInstallGate,
} from "./modules/marketplaceHooks";
import { invalidateLimitCaches } from "./modules/quota";
import { setWorkspacePlan } from "./modules/workspacePlan";

/**
 * The host's side of the commercial contract: the SDK's
 * `CommercialServerContext`, bound to this server's real framework types.
 *
 * The contract itself — every member, hook and payload — is declared once, in
 * `@simitless/plugin-sdk/commercial`, and the commercial repo compiles against
 * the same declaration. It used to be declared here and re-declared there from
 * memory, and the two had drifted without anything able to notice.
 */
export type ServerHostBindings = {
  app: FastifyInstance;
  request: FastifyRequest;
  reply: FastifyReply;
  controlDb: typeof controlDb;
  controlSql: typeof controlSql;
  controlSchema: typeof controlSchema;
};

export type CommercialServerContext = ContractContext<ServerHostBindings>;

interface CommercialServerModule extends CommercialServerModuleExports<ServerHostBindings> {
  default?: PluginManifest | PluginManifest[];
  commercialServerPlugins?: PluginManifest[];
}

async function importCommercialModule(modulePath: string): Promise<CommercialServerModule> {
  let mod: CommercialServerModule;
  try {
    mod = (await import(modulePath)) as CommercialServerModule;
  } catch (error) {
    console.error(`[commercial] failed to load ${modulePath}:`, error);
    throw new Error(
      `SIMITLESS_COMMERCIAL_SERVER is set to "${modulePath}" but it failed to load — refusing to boot as the open build. Fix the module path/exports or unset the variable.`,
    );
  }
  // Same fail-closed reasoning as a failed import: a pro build running
  // against a contract it was not written for would fail at the first paid
  // install rather than here, where somebody is watching the deploy.
  const mismatch = commercialContractMismatch(mod.commercialContractVersion);
  if (mismatch)
    throw new Error(
      `SIMITLESS_COMMERCIAL_SERVER "${modulePath}" is incompatible: ${mismatch}. Upgrade whichever side is older — refusing to boot as a half-working pro build.`,
    );
  return mod;
}

/**
 * The commercial module names capabilities as strings — the SDK cannot name
 * this server's union — so a misspelt one is checked here, at registration.
 * Unchecked it would be a guard that refuses every request, found by the
 * first customer rather than by the deploy.
 */
export function capabilityGuard(capability: string) {
  if (!CAPABILITY_KEYS.includes(capability))
    throw new Error(`[commercial] requireCapability: unknown capability "${capability}"`);
  return requireCapability(capability as CapabilityKey);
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
  if (mod.commercialContractVersion === undefined)
    console.warn(
      `[commercial] ${modulePath} does not declare commercialContractVersion — export COMMERCIAL_CONTRACT_VERSION from @simitless/plugin-sdk/commercial as it, so a contract change is caught at boot`,
    );
  const manifests = mod.commercialServerPlugins ?? mod.default ?? [];
  for (const manifest of Array.isArray(manifests) ? manifests : [manifests]) {
    registry.register(manifest);
  }
  console.log(`[commercial] loaded server plugins from ${modulePath}`);
}

export function commercialContext(app: FastifyInstance): CommercialServerContext {
  return {
    contractVersion: COMMERCIAL_CONTRACT_VERSION,
    app,
    controlDb,
    controlSql,
    controlSchema,
    guards: {
      requireUser,
      requireWorkspaceMember,
      requireAppAccess,
      requireCapability: capabilityGuard,
      requirePlatformAdmin,
    },
    marketplace: {
      setInstallGate: setMarketplaceInstallGate,
      setCommerceLookup: setMarketplaceCommerceLookup,
      getListing,
      listingOfApp,
      sourceListingOf,
    },
    entitlements: {
      setProvider: setEntitlementsProvider,
      invalidate: invalidateLimitCaches,
    },
    workspaces: { setPlan: setWorkspacePlan },
  } satisfies ContractContext<ServerHostBindings>;
}

/**
 * B29 P2: the same module may export `commercialRoutes` — called after the
 * open routes are registered, with the narrow host context above. This is
 * how marketplace billing (closed repo) adds its price/checkout/webhook
 * routes and registers the install gate, without the open repo carrying
 * any payment code.
 *
 * Runs on the open build too, for its last step: whether a commercial module
 * has gated installs here before is a fact of the *deployment*, and a server
 * booting without the module is exactly the one that needs to ask (C-S6).
 */
export async function loadCommercialRoutes(app: FastifyInstance): Promise<void> {
  const modulePath = process.env.SIMITLESS_COMMERCIAL_SERVER || null;
  if (modulePath) {
    const mod = await importCommercialModule(modulePath);
    if (mod.commercialRoutes) {
      await mod.commercialRoutes(commercialContext(app));
      console.log(`[commercial] registered commercial routes from ${modulePath}`);
    }
  }
  await settleCommerceState(modulePath);
}
