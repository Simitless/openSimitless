import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COMMERCE_MISSING_ERROR,
  commerceStateOf,
  installRefusalOf,
  marketplaceCommerceInfo,
  marketplaceCommerceInfoForDisplay,
  marketplaceInstallRefusal,
  priceStateOf,
  republishRefusalOf,
  setCommerceState,
  setMarketplaceCommerceLookup,
  setMarketplaceInstallGate,
} from "./marketplaceHooks";

const INPUT = { workspaceId: "ws_x", listingId: "mkl_x", userId: "usr_x" };

afterEach(() => {
  setMarketplaceInstallGate(null);
  setMarketplaceCommerceLookup(null);
  setCommerceState("open");
});

describe("marketplace commerce hooks (B29 P2)", () => {
  it("fails open: no registered module means free installs and no pricing", async () => {
    expect(await marketplaceInstallRefusal(INPUT)).toBeNull();
    expect(await marketplaceCommerceInfo("mkl_x")).toBeNull();
  });

  it("routes decisions through a registered gate and lookup", async () => {
    setMarketplaceInstallGate(async ({ listingId }) => ({
      allowed: false,
      reason: `buy ${listingId} first`,
      checkoutPath: `/pay/${listingId}`,
    }));
    setMarketplaceCommerceLookup(async () => ({ amount: 4900, currency: "EUR" }));
    setCommerceState("active");

    const refusal = await marketplaceInstallRefusal({ ...INPUT, listingId: "mkl_1" });
    expect(refusal?.status).toBe(402);
    expect(refusal?.body).toEqual({
      error: "buy mkl_1 first",
      needsPurchase: true,
      checkoutPath: "/pay/mkl_1",
    });
    expect(await marketplaceCommerceInfo("mkl_1")).toEqual({ amount: 4900, currency: "EUR" });
  });

  it("fails closed when the gate itself throws", async () => {
    // An install is the one place a commerce outage must not mean "free".
    setMarketplaceInstallGate(async () => {
      throw new Error("billing database unreachable");
    });
    await expect(marketplaceInstallRefusal(INPUT)).rejects.toThrow(/unreachable/);
  });
});

describe("C-S6: a gate that was registered and is gone", () => {
  it("tells the three states apart", () => {
    expect(commerceStateOf(false, false)).toBe("open");
    expect(commerceStateOf(true, true)).toBe("active");
    // A module that registers for the first time is active, marker or not.
    expect(commerceStateOf(false, true)).toBe("active");
    expect(commerceStateOf(true, false)).toBe("missing");
  });

  it("refuses every install with a 503 while missing, free listings included", async () => {
    // Free listings too: the gate was the only thing that knew which were.
    const decide = vi.fn(async () => ({ allowed: true }));
    const refusal = await installRefusalOf("missing", decide);
    expect(refusal).toEqual({ status: 503, body: { error: COMMERCE_MISSING_ERROR } });
    expect(decide).not.toHaveBeenCalled();
  });

  it("consults the gate normally in the other two states", async () => {
    const allow = async () => ({ allowed: true });
    expect(await installRefusalOf("open", allow)).toBeNull();
    expect(await installRefusalOf("active", allow)).toBeNull();
  });

  it("does not trust a live price while the module that knows it is missing", async () => {
    setCommerceState("missing");
    expect(await priceStateOf("mkl_x")).toBe("unknown");
  });
});

describe("the public listing page", () => {
  it("shows the listing without a price when the lookup throws, and says so in the log", async () => {
    setMarketplaceCommerceLookup(async () => {
      throw new Error("prices table missing");
    });
    const log = vi.fn();
    expect(await marketplaceCommerceInfoForDisplay("mkl_x", log)).toBeNull();
    expect(log).toHaveBeenCalledOnce();
  });

  it("still shows a price the lookup does return", async () => {
    setMarketplaceCommerceLookup(async () => ({ amount: 1500, currency: "JPY" }));
    expect(await marketplaceCommerceInfoForDisplay("mkl_x", vi.fn())).toEqual({
      amount: 1500,
      currency: "JPY",
    });
  });
});

describe("C-S7: republishing an installed app", () => {
  const priced = { amount: 4900, currency: "EUR" };

  it("lets an app built here be published, whatever commerce says", () => {
    expect(
      republishRefusalOf({
        sourceListingId: null,
        pricedAtInstall: false,
        sourcePriceNow: "unknown",
      }),
    ).toBeNull();
  });

  it("lets a copy of a free listing be published", () => {
    expect(
      republishRefusalOf({
        sourceListingId: "mkl_1",
        pricedAtInstall: false,
        sourcePriceNow: null,
      }),
    ).toBeNull();
  });

  it("refuses a copy of a listing that is priced now", () => {
    expect(
      republishRefusalOf({
        sourceListingId: "mkl_1",
        pricedAtInstall: false,
        sourcePriceNow: priced,
      })?.status,
    ).toBe(403);
  });

  it("refuses a copy that was sold, even once the maker drops the price", () => {
    // Otherwise every copy already sold is laundered by one price change.
    expect(
      republishRefusalOf({ sourceListingId: "mkl_1", pricedAtInstall: true, sourcePriceNow: null })
        ?.status,
    ).toBe(403);
  });

  it("refuses rather than guesses when the price cannot be checked", () => {
    // A republished paid app cannot be un-sold; a maker can retry later.
    expect(
      republishRefusalOf({
        sourceListingId: "mkl_1",
        pricedAtInstall: false,
        sourcePriceNow: "unknown",
      })?.status,
    ).toBe(503);
  });
});
