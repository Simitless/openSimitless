import { describe, expect, it } from "vitest";
import { isPublicApp, pickByRef, publicPageOf } from "./publicAddress";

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

// B109 — a custom domain sends a visitor who is not in the workspace to the
// app's public page, so it has to know which one there is.
describe("publicPageOf", () => {
  it("is the open page for an open app", () => {
    expect(publicPageOf({ open: true, config: {} }, [])).toBe("open");
  });

  it("is the portal when somebody can sign up for it, or a table is exposed in it", () => {
    expect(publicPageOf({ open: false, config: { portalSignup: true } }, [])).toBe("portal");
    expect(publicPageOf({ open: false, config: {} }, [{}, { portal: true }])).toBe("portal");
  });

  it("is the open page for an app that is both", () => {
    // The open page asks nothing of the visitor; the portal is a sign-in.
    expect(publicPageOf({ open: true, config: { portalSignup: true } }, [{ portal: true }])).toBe(
      "open",
    );
  });

  it("is nothing for a private app, whatever its config looks like", () => {
    expect(publicPageOf({ open: false, config: {} }, [{}])).toBeNull();
    expect(publicPageOf({ open: false, config: null }, [null, { portal: "yes" }])).toBeNull();
  });

  it("agrees with isPublicApp, which is the same question asked as yes or no", () => {
    const cases: [{ open: boolean; config: unknown }, unknown[]][] = [
      [{ open: true, config: {} }, []],
      [{ open: false, config: { portalSignup: true } }, []],
      [{ open: false, config: {} }, [{ portal: true }]],
      [{ open: false, config: {} }, [{}]],
    ];
    for (const [application, tables] of cases) {
      expect(isPublicApp(application, tables)).toBe(publicPageOf(application, tables) !== null);
    }
  });
});
