import { describe, expect, it } from "vitest";
import {
  marketplaceCommerceInfo,
  marketplaceInstallDecision,
  setMarketplaceCommerceLookup,
  setMarketplaceInstallGate,
} from "./marketplaceHooks";

describe("marketplace commerce hooks (B29 P2)", () => {
  it("fails open: no registered module means free installs and no pricing", async () => {
    // Order matters: these run before the set* calls below register anything.
    expect(
      await marketplaceInstallDecision({
        workspaceId: "ws_x",
        listingId: "mkl_x",
        userId: "usr_x",
      }),
    ).toEqual({ allowed: true });
    expect(await marketplaceCommerceInfo("mkl_x")).toBeNull();
  });

  it("routes decisions through a registered gate and lookup", async () => {
    setMarketplaceInstallGate(async ({ listingId }) => ({
      allowed: false,
      reason: `buy ${listingId} first`,
      checkoutPath: `/pay/${listingId}`,
    }));
    setMarketplaceCommerceLookup(async () => ({ amount: 4900, currency: "EUR" }));

    const decision = await marketplaceInstallDecision({
      workspaceId: "ws_x",
      listingId: "mkl_1",
      userId: "usr_x",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.checkoutPath).toBe("/pay/mkl_1");
    expect(await marketplaceCommerceInfo("mkl_1")).toEqual({ amount: 4900, currency: "EUR" });
  });
});
