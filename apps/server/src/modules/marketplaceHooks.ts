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
 * Both are fail-open: no module registered (the open build) means free
 * installs and no pricing shown. The commercial module registers via the
 * `SIMITLESS_COMMERCIAL_SERVER` composition hook (see commercial.ts).
 */

export interface MarketplaceInstallDecision {
  allowed: boolean;
  /** Why the install is refused (shown to the user). */
  reason?: string;
  /** Where the buyer completes the purchase (rendered as the action). */
  checkoutPath?: string;
}

export type MarketplaceInstallGate = (input: {
  workspaceId: string;
  listingId: string;
  userId: string;
}) => Promise<MarketplaceInstallDecision>;

/** What the public listing page may additionally display. */
export interface MarketplaceCommerceInfo {
  /** Price in the smallest currency unit (Stripe convention). */
  amount: number;
  currency: string;
}

export type MarketplaceCommerceLookup = (
  listingId: string,
) => Promise<MarketplaceCommerceInfo | null>;

let installGate: MarketplaceInstallGate | null = null;
let commerceLookup: MarketplaceCommerceLookup | null = null;

export function setMarketplaceInstallGate(gate: MarketplaceInstallGate): void {
  installGate = gate;
}

export function setMarketplaceCommerceLookup(lookup: MarketplaceCommerceLookup): void {
  commerceLookup = lookup;
}

/** Open-build default: every install is allowed. */
export async function marketplaceInstallDecision(input: {
  workspaceId: string;
  listingId: string;
  userId: string;
}): Promise<MarketplaceInstallDecision> {
  return installGate ? installGate(input) : { allowed: true };
}

/** Open-build default: no pricing to show. */
export async function marketplaceCommerceInfo(
  listingId: string,
): Promise<MarketplaceCommerceInfo | null> {
  return commerceLookup ? commerceLookup(listingId) : null;
}
