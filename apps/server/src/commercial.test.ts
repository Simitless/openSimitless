import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { COMMERCIAL_CONTRACT_VERSION } from "@simitless/plugin-sdk/commercial";
import { PluginRegistry } from "@simitless/plugin-sdk";
import { afterEach, describe, expect, it } from "vitest";
import { capabilityGuard, commercialContext, loadCommercialPlugins } from "./commercial";

const dirs: string[] = [];
const original = process.env.SIMITLESS_COMMERCIAL_SERVER;

afterEach(() => {
  if (original === undefined) delete process.env.SIMITLESS_COMMERCIAL_SERVER;
  else process.env.SIMITLESS_COMMERCIAL_SERVER = original;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/**
 * A throwaway commercial module on disk, the way an operator points at one.
 * Beside this file rather than in the system temp dir, which the test
 * runner's module loader does not serve.
 */
function moduleDeclaring(body: string): string {
  const dir = mkdtempSync(join(fileURLToPath(new URL("..", import.meta.url)), ".commercial-"));
  dirs.push(dir);
  const file = join(dir, "module.mjs");
  writeFileSync(file, body);
  return file;
}

describe("the commercial contract version (C-R2)", () => {
  it("refuses to boot a module built for another major", async () => {
    process.env.SIMITLESS_COMMERCIAL_SERVER = moduleDeclaring(
      `export const commercialContractVersion = ${COMMERCIAL_CONTRACT_VERSION + 1};\nexport default [];\n`,
    );
    await expect(loadCommercialPlugins(new PluginRegistry())).rejects.toThrow(
      /incompatible: the commercial module was built for contract v2/,
    );
  });

  it("boots a module built for this one", async () => {
    process.env.SIMITLESS_COMMERCIAL_SERVER = moduleDeclaring(
      `export const commercialContractVersion = ${COMMERCIAL_CONTRACT_VERSION};\nexport default [];\n`,
    );
    await expect(loadCommercialPlugins(new PluginRegistry())).resolves.toBeUndefined();
  });

  it("still boots a module that predates the version, so upgrading is not an outage", async () => {
    process.env.SIMITLESS_COMMERCIAL_SERVER = moduleDeclaring("export default [];\n");
    await expect(loadCommercialPlugins(new PluginRegistry())).resolves.toBeUndefined();
  });
});

describe("the context handed to the module", () => {
  it("says which contract it implements", () => {
    const context = commercialContext({} as never);
    expect(context.contractVersion).toBe(COMMERCIAL_CONTRACT_VERSION);
    expect(typeof context.marketplace.getListing).toBe("function");
    expect(typeof context.marketplace.listingOfApp).toBe("function");
    expect(typeof context.entitlements.invalidate).toBe("function");
  });

  it("hands over the same platform-admin guard /admin uses, for back-office routes", async () => {
    const { requirePlatformAdmin } = await import("./auth/requirePlatformAdmin");
    expect(commercialContext({} as never).guards.requirePlatformAdmin).toBe(requirePlatformAdmin);
  });

  it("refuses a misspelt capability at registration rather than every request after", () => {
    expect(() => capabilityGuard("workspace.biling")).toThrow(/unknown capability/);
    expect(typeof capabilityGuard("workspace.billing")).toBe("function");
  });
});
