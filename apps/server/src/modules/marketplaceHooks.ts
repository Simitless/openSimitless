/**
 * B29 P2 — the marketplace's commerce extension points (M47 pattern: the
 * open build is a no-op, a pro build fills them in). The open platform
 * deliberately carries no payment code; what it carries is a NEUTRAL
 * contract a commercial module can implement:
 *
 * - an install gate, consulted before a listing installs — the open
 *   default allows everything, exactly the behaviour the free
 *   marketplace shipped with;
 * - a commerce lookup, letting the public listing page show pricing the
 *   commercial module owns.
 *
 * Both are fail-open **on a deployment that has never had a commercial
 * module**: no module registered (the open build) means free installs and no
 * pricing shown. A deployment that HAS run one and then boots without it —
 * `SIMITLESS_COMMERCIAL_SERVER` forgotten in a redeploy — is a different
 * state, and used to be indistinguishable from the first: every paid listing
 * installed free, and nothing said so. See `CommerceState` below.
 *
 * The types are the commercial contract's (`@simitless/plugin-sdk/commercial`),
 * so what a module registers is checked against the same declaration.
 */
import type {
  MarketplaceCommerceInfo,
  MarketplaceCommerceLookup,
  MarketplaceInstallDecision,
  MarketplaceInstallGate,
  MarketplaceInstallInput,
} from "@simitless/plugin-sdk/commercial";

export type {
  MarketplaceCommerceInfo,
  MarketplaceCommerceLookup,
  MarketplaceInstallDecision,
  MarketplaceInstallGate,
};

let installGate: MarketplaceInstallGate | null = null;
let commerceLookup: MarketplaceCommerceLookup | null = null;

/** Null unregisters — tests, and a module that turns its commerce off. */
export function setMarketplaceInstallGate(gate: MarketplaceInstallGate | null): void {
  installGate = gate;
}

export function setMarketplaceCommerceLookup(lookup: MarketplaceCommerceLookup | null): void {
  commerceLookup = lookup;
}

export function installGateRegistered(): boolean {
  return installGate !== null;
}

// ---- C-S6: the gate that went missing -------------------------------------

/**
 * - `open` — no commercial module has ever gated installs here. Everything
 *   is free, as the open build always was.
 * - `active` — a gate is registered in this process.
 * - `missing` — a gate was registered here before (the control plane
 *   remembers it) and this process has none. Installs are refused rather
 *   than handed out free.
 *
 * `missing` refuses installs but does not refuse to boot: an operator may be
 * retiring the commercial build on purpose, and a server that will not start
 * is a worse outage than a marketplace that will not install. The way out is
 * deliberate — delete the marker — and the readiness screen says so.
 */
export type CommerceState = "open" | "active" | "missing";

/** The control-plane key the marker is stored under (`platform_flags`). */
export const COMMERCE_MARKER_KEY = "commerce.installGate";

export function commerceStateOf(markerSet: boolean, gateRegistered: boolean): CommerceState {
  if (gateRegistered) return "active";
  return markerSet ? "missing" : "open";
}

/**
 * Settled once at boot, after the commercial module has had its chance to
 * register (commercial.ts). Until then — and in every test that builds the
 * app without booting it — it is `open`, which is the open build's answer.
 */
let commerceState: CommerceState = "open";

export function setCommerceState(state: CommerceState): void {
  commerceState = state;
}

export function currentCommerceState(): CommerceState {
  return commerceState;
}

/** An install refusal, as the route sends it. */
export interface InstallRefusal {
  status: 402 | 503;
  body: { error: string; needsPurchase?: true; checkoutPath?: string | null };
}

export const COMMERCE_MISSING_ERROR =
  "the marketplace's commerce module is missing on this server — installs are paused until it is restored";

/**
 * Whether an install goes ahead. `decide` is only called when there is a gate
 * to consult; in the `missing` state there is none, and every listing is
 * refused — including free ones, because the gate is the only thing that
 * knew which listings are free.
 */
export async function installRefusalOf(
  state: CommerceState,
  decide: () => Promise<MarketplaceInstallDecision>,
): Promise<InstallRefusal | null> {
  if (state === "missing") return { status: 503, body: { error: COMMERCE_MISSING_ERROR } };
  const decision = await decide();
  if (decision.allowed) return null;
  return {
    status: 402,
    body: {
      error: decision.reason ?? "this listing requires a purchase",
      needsPurchase: true,
      checkoutPath: decision.checkoutPath ?? null,
    },
  };
}

/**
 * The install gate as the route consults it. A gate that throws propagates:
 * an install is the one place commerce must fail closed.
 */
export async function marketplaceInstallRefusal(
  input: MarketplaceInstallInput,
): Promise<InstallRefusal | null> {
  return installRefusalOf(commerceState, async () =>
    installGate ? installGate(input) : { allowed: true },
  );
}

/** Open-build default: no pricing to show. */
export async function marketplaceCommerceInfo(
  listingId: string,
): Promise<MarketplaceCommerceInfo | null> {
  return commerceLookup ? commerceLookup(listingId) : null;
}

/**
 * The price for a page a stranger is reading. A lookup that throws is logged
 * and the listing shown without a price: the page is public and its job is to
 * describe the app, and a 500 there served nobody. The install stays gated —
 * this only decides what is *shown*.
 */
export async function marketplaceCommerceInfoForDisplay(
  listingId: string,
  log: (error: unknown) => void = (error) =>
    console.error("[marketplace] commerce lookup failed:", error),
): Promise<MarketplaceCommerceInfo | null> {
  try {
    return await marketplaceCommerceInfo(listingId);
  } catch (error) {
    log(error);
    return null;
  }
}

// ---- C-S7: a paid copy is not the installer's to give away ----------------

export type PriceState = MarketplaceCommerceInfo | null | "unknown";

/**
 * Whether an app may be published to the marketplace, given where it came
 * from. Pure; the route supplies the facts.
 *
 * `sourcePriceNow` is what the commerce lookup says of the source listing
 * today (`unknown` when it threw, or when the commerce module that would know
 * is missing); `pricedAtInstall` is what it said when the copy was made, kept
 * so that a maker later dropping their price — or deleting the listing — does
 * not launder every copy already sold. Either being priced refuses.
 *
 * Unknown refuses too. Publishing is a maker's action with no deadline, and
 * a republished paid app cannot be un-sold, so the one answer that must not
 * come out of an outage is "yes".
 */
export function republishRefusalOf(input: {
  sourceListingId: string | null;
  pricedAtInstall: boolean;
  sourcePriceNow: PriceState;
}): { status: 403 | 503; error: string } | null {
  if (!input.sourceListingId) return null;
  if (input.pricedAtInstall || (input.sourcePriceNow && input.sourcePriceNow !== "unknown"))
    return {
      status: 403,
      error:
        "this app was installed from a paid marketplace listing, so it cannot be published to the marketplace again",
    };
  if (input.sourcePriceNow === "unknown")
    return {
      status: 503,
      error:
        "whether this app's marketplace source is paid cannot be checked right now — try again later",
    };
  return null;
}

/** What the lookup says of a listing right now, with failure made explicit. */
export async function priceStateOf(listingId: string): Promise<PriceState> {
  if (commerceState === "missing") return "unknown";
  try {
    return await marketplaceCommerceInfo(listingId);
  } catch (error) {
    console.error("[marketplace] commerce lookup failed:", error);
    return "unknown";
  }
}
