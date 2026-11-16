import { describe, expect, it } from "vitest";
import { isPublicApp, pickByRef } from "./publicAddress";

const crm = { id: "app_01m7bhpg2zfevr9nq74gs0xe4s", slug: "customers", pastSlugs: ["crm"] };
const stock = { id: "app_01m7bhpg2zfevr9nq74gs0xe4t", slug: "stock", pastSlugs: [] };

describe("pickByRef", () => {
  it("finds a thing by its id, its slug, or a slug it used to have", () => {
    expect(pickByRef([crm, stock], crm.id)).toBe(crm);
    expect(pickByRef([crm, stock], "customers")).toBe(crm);
    expect(pickByRef([crm, stock], "crm")).toBe(crm);
    expect(pickByRef([crm, stock], "stock")).toBe(stock);
    expect(pickByRef([crm, stock], "nothing")).toBeUndefined();
  });

  it("prefers what is called that today over what used to be", () => {
    // Rows older than the uniqueness guard: one's past is another's present.
    const renamed = { ...stock, pastSlugs: ["customers"] };
    expect(pickByRef([renamed, crm], "customers")).toBe(crm);
  });

  it("does not trip over a past_slugs value that is not a list", () => {
    expect(pickByRef([{ ...crm, pastSlugs: null }], "crm")).toBeUndefined();
    expect(pickByRef([{ ...crm, pastSlugs: "crm" }], "crm")).toBeUndefined();
  });
});

describe("isPublicApp", () => {
  it("is an open app", () => {
    expect(isPublicApp({ open: true, config: {} }, [])).toBe(true);
  });

  it("is an app people can sign up to a portal for", () => {
    expect(isPublicApp({ open: false, config: { portalSignup: true } }, [])).toBe(true);
  });

  it("is an app with a table exposed to a portal", () => {
    expect(isPublicApp({ open: false, config: {} }, [{}, { portal: true }])).toBe(true);
  });

  it("is not a private app, whatever its config happens to hold", () => {
    expect(isPublicApp({ open: false, config: null }, [])).toBe(false);
    expect(
      isPublicApp({ open: false, config: { portalSignup: "yes" } }, [{ portal: 1 }, null]),
    ).toBe(false);
  });
});
