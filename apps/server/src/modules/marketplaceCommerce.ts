/**
 * The database half of the marketplace's commerce seam — what
 * `marketplaceHooks.ts` decides about, read from and written to the control
 * plane. Split so the decisions stay pure functions a test can call.
 */
import { controlSchema } from "@simitless/core";
import type { MarketplaceListingSummary } from "@simitless/plugin-sdk/commercial";
import { and, eq } from "drizzle-orm";
import { controlDb } from "../db/control";
import {
  COMMERCE_MARKER_KEY,
  type CommerceState,
  commerceStateOf,
  installGateRegistered,
  type PriceState,
  priceStateOf,
  republishRefusalOf,
  setCommerceState,
} from "./marketplaceHooks";

const { marketplaceInstalls, marketplaceListings, platformFlags } = controlSchema;

// ---- C-R3: listings, for the commercial module ----------------------------

const summaryColumns = {
  id: marketplaceListings.id,
  workspaceId: marketplaceListings.workspaceId,
  appId: marketplaceListings.appId,
  title: marketplaceListings.title,
};

async function withSource(
  row: Omit<MarketplaceListingSummary, "sourceListingId"> | undefined,
): Promise<MarketplaceListingSummary | null> {
  if (!row) return null;
  return { ...row, sourceListingId: await sourceListingOf(row.workspaceId, row.appId) };
}

export async function getListing(listingId: string): Promise<MarketplaceListingSummary | null> {
  const [row] = await controlDb
    .select(summaryColumns)
    .from(marketplaceListings)
    .where(eq(marketplaceListings.id, listingId))
    .limit(1);
  return withSource(row);
}

/**
 * Both ids, not the app id alone: app ids are unique, but "the listing of
 * this app *in this workspace*" is the question a maker-side route is asking,
 * and answering it for another workspace's app is how a price gets set on a
 * listing its caller does not own.
 */
export async function listingOfApp(
  workspaceId: string,
  appId: string,
): Promise<MarketplaceListingSummary | null> {
  const [row] = await controlDb
    .select(summaryColumns)
    .from(marketplaceListings)
    .where(
      and(eq(marketplaceListings.workspaceId, workspaceId), eq(marketplaceListings.appId, appId)),
    )
    .limit(1);
  return withSource(row);
}

// ---- C-S7: provenance -----------------------------------------------------

export async function recordInstall(input: {
  workspaceId: string;
  appId: string;
  listingId: string;
  priceAtInstall: PriceState;
  installedBy: string;
}): Promise<void> {
  await controlDb
    .insert(marketplaceInstalls)
    .values({ ...input, priceAtInstall: input.priceAtInstall ?? null })
    .onConflictDoNothing();
}

export async function provenanceOf(
  workspaceId: string,
  appId: string,
): Promise<{ listingId: string; pricedAtInstall: boolean } | null> {
  const [row] = await controlDb
    .select({
      listingId: marketplaceInstalls.listingId,
      priceAtInstall: marketplaceInstalls.priceAtInstall,
    })
    .from(marketplaceInstalls)
    .where(
      and(eq(marketplaceInstalls.workspaceId, workspaceId), eq(marketplaceInstalls.appId, appId)),
    )
    .limit(1);
  if (!row) return null;
  // Only a recorded price counts as "sold". An install whose lookup failed
  // ("unknown") is judged on the live lookup instead — refusing it forever
  // over a blip at install time would punish the buyer of a free app.
  const priced = typeof row.priceAtInstall === "object" && row.priceAtInstall !== null;
  return { listingId: row.listingId, pricedAtInstall: priced };
}

export async function sourceListingOf(workspaceId: string, appId: string): Promise<string | null> {
  return (await provenanceOf(workspaceId, appId))?.listingId ?? null;
}

/** Whether this app may be published; `republishRefusalOf` holds the rule. */
export async function republishRefusal(
  workspaceId: string,
  appId: string,
): Promise<{ status: 403 | 503; error: string } | null> {
  const provenance = await provenanceOf(workspaceId, appId);
  if (!provenance) return null;
  return republishRefusalOf({
    sourceListingId: provenance.listingId,
    pricedAtInstall: provenance.pricedAtInstall,
    sourcePriceNow: await priceStateOf(provenance.listingId),
  });
}

// ---- C-S6: the marker -----------------------------------------------------

async function commerceMarkerSet(): Promise<boolean> {
  const [row] = await controlDb
    .select({ key: platformFlags.key })
    .from(platformFlags)
    .where(eq(platformFlags.key, COMMERCE_MARKER_KEY))
    .limit(1);
  return Boolean(row);
}

/**
 * Called once at boot, after the commercial module has registered (or not).
 * With a gate, the marker is written — every boot, so `updated_at` says when a
 * gated server last ran here. Without one, the marker decides between `open`
 * and `missing`.
 */
export async function settleCommerceState(modulePath: string | null): Promise<CommerceState> {
  const gated = installGateRegistered();
  if (gated) {
    const value = { module: modulePath, registeredAt: new Date().toISOString() };
    await controlDb
      .insert(platformFlags)
      .values({ key: COMMERCE_MARKER_KEY, value })
      .onConflictDoUpdate({ target: platformFlags.key, set: { value, updatedAt: new Date() } });
  }
  const state = commerceStateOf(gated || (await commerceMarkerSet()), gated);
  setCommerceState(state);
  if (state === "missing")
    console.error(
      "[commercial] a commercial module has gated marketplace installs on this deployment before, and none is loaded now — installs are refused until SIMITLESS_COMMERCIAL_SERVER is restored, or the platform_flags row 'commerce.installGate' is deleted on purpose",
    );
  return state;
}
