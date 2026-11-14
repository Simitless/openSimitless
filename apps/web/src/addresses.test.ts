import { beforeEach, describe, expect, it } from "vitest";
import {
  addressSlug,
  canonicalAddress,
  firstUnresolvedRef,
  forgetAddresses,
  rememberApplications,
  rememberDashboards,
  rememberTables,
  rememberWorkspaces,
  slugsFor,
  toInternalPath,
  toPublicPath,
} from "./addresses";

const WS = "ws_01m7bhnnnmer79r6m8pt8crgv7";
const APP = "app_01m7bhpg2zfevr9nq74gs0xe4s";
const TABLE = "typ_01m7bhpg2sfez9nm41j9ckysv8";
const TABLE_2 = "typ_01m7bhpg2sfez9nm41j9ckysv9";
const DASH = "dsh_01m7bhpg2sfez9nm41j9ckysv8";
const REC = "rec_01m7bhpg2sfez9nm41j9ckysv8";

function learnEverything(): void {
  rememberWorkspaces([{ id: WS, slug: "acme" }]);
  rememberApplications(WS, [{ id: APP, slug: "crm" }]);
  rememberTables(APP, [
    { id: TABLE, name: "Projects" },
    { id: TABLE_2, name: "Projects" },
  ]);
  rememberDashboards(APP, [{ id: DASH, name: "Sales overview" }]);
}

beforeEach(forgetAddresses);

describe("addressSlug", () => {
  it("makes a name typeable", () => {
    expect(addressSlug("  Client Project Tracker ")).toBe("client-project-tracker");
    expect(addressSlug("Café & Crème")).toBe("cafe-creme");
  });

  it("keeps letters of any script, so a non-Latin name still gets an address", () => {
    expect(addressSlug("Проекты 2026")).toBe("проекты-2026");
    expect(addressSlug("顧客")).toBe("顧客");
  });

  it("never yields an underscore, which is what separates a slug from a typed id", () => {
    expect(addressSlug("ws_01m7bhnnnmer79r6m8pt8crgv7")).not.toContain("_");
  });

  it("is empty for a name with nothing in it to keep", () => {
    expect(addressSlug("— 🎉 —")).toBe("");
  });
});

describe("slugsFor", () => {
  it("numbers duplicates in list order and skips the unsluggable", () => {
    const slugs = slugsFor([
      { id: "a", name: "Notes" },
      { id: "b", name: "notes" },
      { id: "c", name: "🎉" },
    ]);
    expect(slugs.get("a")).toBe("notes");
    expect(slugs.get("b")).toBe("notes-2");
    expect(slugs.has("c")).toBe(false);
  });
});

describe("translation", () => {
  it("shows names for everything it knows, at every depth", () => {
    learnEverything();
    expect(toPublicPath(`/w/${WS}`)).toBe("/w/acme");
    expect(toPublicPath(`/w/${WS}/settings`)).toBe("/w/acme/settings");
    expect(toPublicPath(`/w/${WS}/a/${APP}`)).toBe("/w/acme/a/crm");
    expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}`)).toBe("/w/acme/a/crm/t/projects");
    expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE_2}/e/${REC}`)).toBe(
      `/w/acme/a/crm/t/projects-2/e/${REC}`,
    );
    expect(toPublicPath(`/w/${WS}/a/${APP}/dashboards/${DASH}`)).toBe(
      "/w/acme/a/crm/dashboards/sales-overview",
    );
  });

  it("round-trips", () => {
    learnEverything();
    for (const internal of [
      `/w/${WS}`,
      `/w/${WS}/a/${APP}/workflows`,
      `/w/${WS}/a/${APP}/t/${TABLE}/e/${REC}`,
      `/w/${WS}/a/${APP}/dashboards/${DASH}`,
    ]) {
      expect(toInternalPath(toPublicPath(internal))).toBe(internal);
    }
  });

  it("leaves an id it has not met as an id — correct, only not yet pretty", () => {
    rememberWorkspaces([{ id: WS, slug: "acme" }]);
    expect(toPublicPath(`/w/${WS}/a/${APP}`)).toBe(`/w/acme/a/${APP}`);
  });

  it("leaves a name it has not met as a name, and says which", () => {
    expect(toInternalPath("/w/acme/a/crm")).toBe("/w/acme/a/crm");
    expect(firstUnresolvedRef("/w/acme/a/crm")).toEqual({ kind: "workspace", ref: "acme" });

    rememberWorkspaces([{ id: WS, slug: "acme" }]);
    const partly = toInternalPath("/w/acme/a/crm/t/projects");
    expect(partly).toBe(`/w/${WS}/a/crm/t/projects`);
    expect(firstUnresolvedRef(partly)).toEqual({
      kind: "application",
      ref: "crm",
      workspaceId: WS,
    });
  });

  it("reports nothing unresolved once every named segment is an id", () => {
    expect(firstUnresolvedRef(`/w/${WS}/a/${APP}/t/${TABLE}/e/${REC}`)).toBeNull();
    expect(firstUnresolvedRef("/account")).toBeNull();
  });

  it("does not touch paths outside /w/, or the segments that are not names", () => {
    learnEverything();
    expect(toPublicPath("/account")).toBe("/account");
    expect(toInternalPath("/p/acme")).toBe("/p/acme");
    expect(toPublicPath(`/w/${WS}/a/${APP}/pages/${REC}`)).toBe(`/w/acme/a/crm/pages/${REC}`);
  });

  it("does not resolve an application's name under the wrong workspace", () => {
    learnEverything();
    rememberWorkspaces([
      { id: WS, slug: "acme" },
      { id: "ws_01m7bhnnnmer79r6m8pt8crgv8", slug: "other" },
    ]);
    expect(toInternalPath("/w/other/a/crm")).toBe("/w/ws_01m7bhnnnmer79r6m8pt8crgv8/a/crm");
  });

  it("encodes a non-Latin name for the address and reads it back", () => {
    rememberWorkspaces([{ id: WS, slug: "acme" }]);
    rememberApplications(WS, [{ id: APP, slug: "crm" }]);
    rememberTables(APP, [{ id: TABLE, name: "Проекты" }]);
    const address = toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}`);
    expect(decodeURIComponent(address)).toBe("/w/acme/a/crm/t/проекты");
    expect(toInternalPath(address)).toBe(`/w/${WS}/a/${APP}/t/${TABLE}`);
  });
});

describe("canonicalAddress", () => {
  it("is null when the address is already what it should be", () => {
    learnEverything();
    expect(canonicalAddress("/w/acme/a/crm")).toBeNull();
    expect(canonicalAddress("/account")).toBeNull();
  });

  it("upgrades an id address once the name is known", () => {
    learnEverything();
    expect(canonicalAddress(`/w/${WS}/a/${APP}/t/${TABLE}`)).toBe("/w/acme/a/crm/t/projects");
  });

  it("follows a rename: the previous slug still resolves, and moves to the current one", () => {
    rememberWorkspaces([{ id: WS, slug: "acme-ltd", pastSlugs: ["acme"] }]);
    expect(toInternalPath("/w/acme")).toBe(`/w/${WS}`);
    expect(canonicalAddress("/w/acme")).toBe("/w/acme-ltd");
  });

  it("forgets a table's old name on rename — a derived slug has no history", () => {
    learnEverything();
    rememberTables(APP, [{ id: TABLE, name: "Jobs" }]);
    expect(toInternalPath("/w/acme/a/crm/t/projects")).toBe(`/w/${WS}/a/${APP}/t/projects`);
    expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}`)).toBe("/w/acme/a/crm/t/jobs");
  });
});
