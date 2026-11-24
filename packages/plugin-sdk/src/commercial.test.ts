import { describe, expect, it } from "vitest";
import {
  COMMERCIAL_CONTRACT_VERSION,
  type CommercialServerContext,
  commercialContractMismatch,
  LIMIT_KEYS,
} from "./commercial.js";

describe("commercialContractMismatch", () => {
  it("accepts a module built against this major", () => {
    expect(commercialContractMismatch(COMMERCIAL_CONTRACT_VERSION)).toBeNull();
  });

  it("accepts a module that declares nothing, so existing deployments still boot", () => {
    expect(commercialContractMismatch(undefined)).toBeNull();
  });

  it("refuses another major, in words an operator can act on", () => {
    expect(commercialContractMismatch(2, 1)).toMatch(/built for contract v2.*provides v1/);
  });

  it("compares the major only", () => {
    expect(commercialContractMismatch(1.4, 1)).toBeNull();
  });

  it("refuses a declaration that is not a version at all", () => {
    expect(commercialContractMismatch("1", 1)).toMatch(/positive number/);
    expect(commercialContractMismatch(0, 1)).toMatch(/positive number/);
  });
});

describe("the contract's shape", () => {
  it("names every limit a plan can raise, including the per-user workspace cap", () => {
    // `customDomains` (B117): the count that replaced selling the first one.
    expect([...LIMIT_KEYS].sort()).toEqual(
      [
        "aiSpendPerDay",
        "apps",
        "customDomains",
        "entries",
        "maxWorkspacesPerUser",
        "storageMb",
      ].sort(),
    );
  });

  it("can be bound to concrete host types without the SDK naming them", () => {
    // A compile-time assertion as much as a runtime one: a consumer binds the
    // framework types it has, and the rest of the contract is fixed here.
    type Bound = CommercialServerContext<{
      app: { register: () => void };
      request: { id: string };
      reply: { code: (status: number) => void };
      controlDb: unknown;
      controlSql: unknown;
      controlSchema: unknown;
    }>;
    const guard: Bound["guards"]["requireUser"] = (request) => request.id;
    expect(guard({ id: "r1" }, { code: () => {} })).toBe("r1");
  });
});
