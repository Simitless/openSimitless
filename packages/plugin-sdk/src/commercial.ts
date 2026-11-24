/**
 * The contract between the open server and a commercial module loaded through
 * `SIMITLESS_COMMERCIAL_SERVER`.
 *
 * It used to exist twice: the server declared `CommercialServerContext` from
 * its own internals, and the commercial repo re-declared the parts it used,
 * structurally, from memory. The copies had already drifted — the server
 * passed `controlDb`, `controlSchema` and `entitlements` the other side had
 * never heard of — and nothing could notice, because each side type-checked
 * only against itself. One declaration, here, is what both now compile
 * against.
 *
 * **Types, plus two pure helpers, and deliberately nothing else.** The SDK is
 * MIT and depends on no server code, no fastify and no database driver, so
 * the host's own framework types cannot be named here. They are parameters
 * instead (`CommercialHostBindings`): the server binds them to its real
 * `FastifyInstance` and drizzle handle, the commercial repo to the same
 * packages' published types, and what the contract pins — the shape, the
 * names, the hooks and their payloads, the version — is exactly the part that
 * drifted.
 */

/**
 * The contract's MAJOR version. Bump it for any change a commercial module
 * could be broken by (a renamed member, a narrowed payload); adding an
 * optional member is not one. The server refuses to boot a module that
 * declares a different major — a pro build silently running against a host
 * it does not understand is the failure this exists to make loud.
 */
export const COMMERCIAL_CONTRACT_VERSION = 1;

/**
 * Why a module's declared contract cannot be loaded, or null when it can.
 *
 * A module that declares nothing is accepted: every module written before
 * the version existed declares nothing, and refusing them would turn this
 * change into an outage. The server warns instead.
 */
export function commercialContractMismatch(
  declared: unknown,
  host: number = COMMERCIAL_CONTRACT_VERSION,
): string | null {
  if (declared === undefined) return null;
  if (typeof declared !== "number" || !Number.isFinite(declared) || declared < 1)
    return `commercialContractVersion must be a positive number, got ${JSON.stringify(declared)}`;
  const major = Math.trunc(declared);
  if (major === host) return null;
  return `the commercial module was built for contract v${major}, this server provides v${host}`;
}

/**
 * The host's framework types, supplied by whichever side is compiling. Each
 * is `unknown` by default, so a consumer that does not touch one never has to
 * name it.
 */
export interface CommercialHostBindings {
  /** The server's `FastifyInstance`. */
  app: unknown;
  request: unknown;
  reply: unknown;
  /** Drizzle handle over the control database. */
  controlDb: unknown;
  /** Raw `postgres` client for the control database (queries and DDL). */
  controlSql: unknown;
  /** The control-plane table definitions (`@simitless/core` `controlSchema`). */
  controlSchema: unknown;
}

/** A fastify preHandler, in the host's own request and reply types. */
export type CommercialGuard<H extends CommercialHostBindings = CommercialHostBindings> = (
  request: H["request"],
  reply: H["reply"],
) => unknown;

// ---- Marketplace -----------------------------------------------------------

export interface MarketplaceInstallInput {
  workspaceId: string;
  listingId: string;
  userId: string;
}

export interface MarketplaceInstallDecision {
  allowed: boolean;
  /** Why the install is refused (shown to the user). */
  reason?: string;
  /** Where the buyer completes the purchase (rendered as the action). */
  checkoutPath?: string;
}

/** Consulted before a listing installs. Throwing refuses the install. */
export type MarketplaceInstallGate = (
  input: MarketplaceInstallInput,
) => Promise<MarketplaceInstallDecision>;

/** What the public listing page may additionally display. */
export interface MarketplaceCommerceInfo {
  /** Price in the currency's minor unit (Stripe convention; see `formatMoney`). */
  amount: number;
  /** ISO 4217 code. */
  currency: string;
}

/**
 * A listing's price, or null when it is free. Also what the host asks before
 * letting a copy of an installed app be republished, so "priced" here means
 * "this listing's copies are not the installer's to give away".
 */
export type MarketplaceCommerceLookup = (
  listingId: string,
) => Promise<MarketplaceCommerceInfo | null>;

/**
 * A marketplace listing as the host describes it to the commercial module.
 * The module used to read `marketplace_listings` by raw SQL, which made a
 * Platform migration renaming a column a runtime break in paid checkout; this
 * is the same four facts through a door the Platform keeps stable.
 */
export interface MarketplaceListingSummary {
  id: string;
  workspaceId: string;
  appId: string;
  title: string;
  /**
   * The listing the published app was itself installed from, or null. A
   * listing whose source is priced should not exist — the host refuses to
   * publish one — but a module deciding about exports or payouts can see it.
   */
  sourceListingId: string | null;
}

// ---- Entitlements ----------------------------------------------------------

/** The limits a plan can raise. Named, not free-form: each one has a caller. */
export type LimitKey =
  | "entries"
  | "apps"
  | "storageMb"
  | "aiSpendPerDay"
  | "maxWorkspacesPerUser"
  | "customDomains";

export const LIMIT_KEYS: readonly LimitKey[] = [
  "entries",
  "apps",
  "storageMb",
  // Micro-cents per UTC day, the unit AI_MAX_SPEND_PER_DAY_PER_WORKSPACE uses.
  "aiSpendPerDay",
  // Workspaces a user may OWN. Resolved across the plans of the workspaces
  // they already own, since the one being created has no plan yet.
  "maxWorkspacesPerUser",
  // Custom domains a workspace may claim, proved or not (B117). A count a
  // plan can raise, in place of the `customDomain` feature a plan could
  // withhold: see the note on features below.
  "customDomains",
];

export interface PlanEntitlements {
  /** 0 means unlimited, as it does throughout the platform's quota code. */
  limits?: Partial<Record<LimitKey, number>>;
  /**
   * Named capabilities of the plan (not user roles). The host gates
   * `customDomain` and `whiteLabel` on these. `customDomain` is kept for a
   * build that already names it, and nothing in the open platform does: the
   * owner's decision (2026-11-21) is that a custom domain is not sold, and
   * what bounds it is the `customDomains` limit above. A provider that answers with a
   * `features` list is authoritative for every feature; without a list it has
   * no opinion, and the host allows the feature unless `PLAN_LIMITS` gates it.
   */
  features?: string[];
}

/**
 * How a paid build answers "what does this workspace's plan allow". Returning
 * null defers to `PLAN_LIMITS`; throwing is logged and treated the same way.
 */
export type EntitlementsProvider = (
  workspaceId: string,
  planId: string | null,
) => Promise<PlanEntitlements | null>;

// ---- The context -----------------------------------------------------------

/**
 * What a commercial module's `commercialRoutes` receives: enough of the host
 * to add authenticated routes and its own control-plane tables without
 * importing server internals. Deliberately narrow — everything on it is
 * something the open server already exposes to its own routes.
 */
export interface CommercialServerContext<
  H extends CommercialHostBindings = CommercialHostBindings,
> {
  /** `COMMERCIAL_CONTRACT_VERSION` of the host that built this context. */
  contractVersion: number;
  app: H["app"];
  controlDb: H["controlDb"];
  controlSql: H["controlSql"];
  controlSchema: H["controlSchema"];
  guards: {
    requireUser: CommercialGuard<H>;
    requireWorkspaceMember: CommercialGuard<H>;
    requireAppAccess: CommercialGuard<H>;
    /**
     * A string rather than the host's capability union, which the SDK cannot
     * name. The host throws at registration for a capability it does not
     * know, so a typo fails the boot instead of refusing every request.
     */
    requireCapability: (capability: string) => CommercialGuard<H>;
    /**
     * The deployment's operators (a verified address in `ADMIN_EMAILS`), for
     * routes that act across workspaces — a billing back office, say. Runs
     * after `requireUser`.
     */
    requirePlatformAdmin: CommercialGuard<H>;
  };
  marketplace: {
    setInstallGate: (gate: MarketplaceInstallGate) => void;
    setCommerceLookup: (lookup: MarketplaceCommerceLookup) => void;
    getListing: (listingId: string) => Promise<MarketplaceListingSummary | null>;
    listingOfApp: (workspaceId: string, appId: string) => Promise<MarketplaceListingSummary | null>;
    /** The listing an installed app came from, or null for an app built here. */
    sourceListingOf: (workspaceId: string, appId: string) => Promise<string | null>;
  };
  /**
   * The open platform enforces the limits — the routes that must refuse are
   * there, and a layer that cannot see them cannot gate them — while what a
   * subscription grants is a fact only the commercial build has.
   */
  entitlements: {
    setProvider: (provider: EntitlementsProvider | null) => void;
    /**
     * Forget the cached plan of one workspace (or all), so a subscription
     * change is enforced now rather than at the end of the cache TTL.
     */
    invalidate: (workspaceId?: string) => void;
  };
  workspaces: {
    /**
     * Record the plan a subscription grants in `settings.plan`, the string
     * the platform itself reads (entitlements, AI tiering, admin views);
     * `null` clears it. Drops the cached limits for that workspace.
     */
    setPlan: (workspaceId: string, plan: string | null) => Promise<void>;
  };
}

/** What `SIMITLESS_COMMERCIAL_SERVER` names: the module's recognised exports. */
export interface CommercialServerModuleExports<
  H extends CommercialHostBindings = CommercialHostBindings,
> {
  /** The `COMMERCIAL_CONTRACT_VERSION` the module was compiled against. */
  commercialContractVersion?: number;
  commercialRoutes?: (context: CommercialServerContext<H>) => Promise<void>;
}

export { currencyExponent, formatMoney, fromMinorUnits } from "./money.js";
