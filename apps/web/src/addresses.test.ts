import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  movedPublicAddress,
  addressSlug,
  canonicalAddress,
  firstUnresolvedRef,
  forgetAddresses,
  HOST_ADDRESS_HEADS,
  hasNamesFor,
  hostHomePath,
  mayBeHostAddress,
  publicRefs,
  rememberHost,
  rememberApplications,
  rememberDashboards,
  rememberPublicApp,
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

describe("public addresses", () => {
  const found = { workspaceId: WS, workspaceSlug: "acme", appId: APP, appSlug: "crm" };

  it("reads the two names out of an open-app or portal address", () => {
    expect(publicRefs("/open/acme/crm")).toEqual({ workspaceRef: "acme", appRef: "crm" });
    expect(publicRefs("/portal/acme/crm/")).toEqual({ workspaceRef: "acme", appRef: "crm" });
    expect(publicRefs("/open/acme/crm/legal")).toEqual({ workspaceRef: "acme", appRef: "crm" });
    expect(publicRefs("/w/acme/a/crm")).toBeNull();
    expect(publicRefs("/open/acme")).toBeNull();
  });

  it("says a public address in names is unresolved until the lookup has answered", () => {
    expect(firstUnresolvedRef("/open/acme/crm")).toEqual({ kind: "workspace", ref: "acme" });
    rememberPublicApp(found);
    expect(toInternalPath("/open/acme/crm")).toBe(`/open/${WS}/${APP}`);
    expect(toInternalPath("/portal/acme/crm")).toBe(`/portal/${WS}/${APP}`);
    expect(toInternalPath("/open/acme/crm/legal")).toBe(`/open/${WS}/${APP}/legal`);
    expect(firstUnresolvedRef(`/open/${WS}/${APP}`)).toBeNull();
  });

  it("shows names for an address that arrived in ids", () => {
    rememberPublicApp(found);
    expect(canonicalAddress(`/open/${WS}/${APP}`)).toBe("/open/acme/crm");
    expect(canonicalAddress(`/portal/${WS}/${APP}`)).toBe("/portal/acme/crm");
  });

  it("follows a rename: the name the address was written with still finds the app", () => {
    rememberPublicApp(
      { ...found, workspaceSlug: "acme-ltd", appSlug: "customers" },
      { workspaceRef: "acme", appRef: "crm" },
    );
    expect(toInternalPath("/open/acme/crm")).toBe(`/open/${WS}/${APP}`);
    expect(canonicalAddress("/open/acme/crm")).toBe("/open/acme-ltd/customers");
  });

  it("is not forgotten when this account's own lists arrive", () => {
    // A signed-in visitor on somebody else's open app: their workspace list
    // is the whole truth about what they belong to, and says nothing of this.
    rememberPublicApp(found);
    rememberWorkspaces([{ id: "ws_01m7bhnnnmer79r6m8pt8crgv8", slug: "mine" }]);
    rememberApplications(WS, []);
    expect(toInternalPath("/open/acme/crm")).toBe(`/open/${WS}/${APP}`);
  });

  it("uses what a member's own lists already say, with no lookup", () => {
    // The maker copying their own app's public link.
    learnEverything();
    expect(toPublicPath(`/open/${WS}/${APP}`)).toBe("/open/acme/crm");
    expect(toPublicPath(`/portal/${WS}/${APP}`)).toBe("/portal/acme/crm");
  });
});

describe("on a custom domain", () => {
  const OTHER_APP = "app_01m7bhpg2zfevr9nq74gs0xe4t";
  const everyAppAddress = [
    `/w/${WS}/a/${APP}`,
    `/w/${WS}/a/${APP}/t/${TABLE}`,
    `/w/${WS}/a/${APP}/t/${TABLE}/e/${REC}`,
    `/w/${WS}/a/${APP}/dashboards`,
    `/w/${WS}/a/${APP}/dashboards/${DASH}`,
    `/w/${WS}/a/${APP}/workflows`,
    `/w/${WS}/a/${APP}/pages/pg_01m7bhpg2sfez9nm41j9ckysv8`,
  ];

  describe("that is the workspace's", () => {
    beforeEach(() => {
      learnEverything();
      rememberHost({ workspaceId: WS, appId: null });
    });

    it("leaves the workspace out of every address inside it", () => {
      expect(toPublicPath(`/w/${WS}`)).toBe("/");
      expect(toPublicPath(`/w/${WS}/settings`)).toBe("/settings");
      expect(toPublicPath(`/w/${WS}/a/${APP}`)).toBe("/a/crm");
      expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}`)).toBe("/a/crm/t/projects");
      expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}/e/${REC}`)).toBe(
        `/a/crm/t/projects/e/${REC}`,
      );
      expect(toPublicPath(`/w/${WS}/a/${APP}/dashboards/${DASH}`)).toBe(
        "/a/crm/dashboards/sales-overview",
      );
    });

    it("reads a short address back as the page it came from", () => {
      for (const internal of [`/w/${WS}`, `/w/${WS}/settings`, ...everyAppAddress]) {
        expect(toInternalPath(toPublicPath(internal))).toBe(internal);
      }
      expect(toInternalPath("/a/crm/t/projects-2")).toBe(`/w/${WS}/a/${APP}/t/${TABLE_2}`);
    });

    it("reads `/` as the workspace: one address cannot be two pages", () => {
      expect(toInternalPath("/")).toBe(`/w/${WS}`);
      expect(hostHomePath()).toBe(`/w/${WS}`);
    });

    it("does not read an app's short address: this host names no app", () => {
      expect(toInternalPath("/t/projects")).toBe("/t/projects");
    });
  });

  describe("that is one app's", () => {
    beforeEach(() => {
      learnEverything();
      rememberHost({ workspaceId: WS, appId: APP });
    });

    it("leaves the workspace and the app out of every address inside the app", () => {
      expect(toPublicPath(`/w/${WS}/a/${APP}`)).toBe("/");
      expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}`)).toBe("/t/projects");
      expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}/e/${REC}`)).toBe(`/t/projects/e/${REC}`);
      expect(toPublicPath(`/w/${WS}/a/${APP}/dashboards`)).toBe("/dashboards");
      expect(toPublicPath(`/w/${WS}/a/${APP}/dashboards/${DASH}`)).toBe(
        "/dashboards/sales-overview",
      );
      expect(toPublicPath(`/w/${WS}/a/${APP}/workflows`)).toBe("/workflows");
    });

    it("reads a short address back as the page it came from", () => {
      for (const internal of everyAppAddress) {
        expect(toInternalPath(toPublicPath(internal))).toBe(internal);
      }
      expect(hostHomePath()).toBe(`/w/${WS}/a/${APP}`);
    });

    it("keeps the long address for the rest of the workspace, which the host does not name", () => {
      rememberApplications(WS, [
        { id: APP, slug: "crm" },
        { id: OTHER_APP, slug: "stock" },
      ]);
      expect(toPublicPath(`/w/${WS}`)).toBe("/w/acme");
      expect(toPublicPath(`/w/${WS}/settings`)).toBe("/w/acme/settings");
      expect(toPublicPath(`/w/${WS}/a/${OTHER_APP}/workflows`)).toBe("/w/acme/a/stock/workflows");
      // …and does not take the workspace's short spelling for its own.
      expect(toInternalPath("/settings")).toBe("/settings");
      expect(toInternalPath("/a/stock")).toBe("/a/stock");
    });
  });

  it("accepts the long address too, and says the short one is the address to show", () => {
    learnEverything();
    rememberHost({ workspaceId: WS, appId: APP });
    for (const long of [`/w/${WS}/a/${APP}/t/${TABLE}`, "/w/acme/a/crm/t/projects"]) {
      expect(toInternalPath(long)).toBe(`/w/${WS}/a/${APP}/t/${TABLE}`);
      expect(canonicalAddress(long)).toBe("/t/projects");
    }
    expect(canonicalAddress("/t/projects")).toBeNull();
  });

  it("shortens before any name is known: the host's ids are enough", () => {
    // Somebody opening a colleague's link in a browser that has fetched nothing.
    rememberHost({ workspaceId: WS, appId: APP });
    expect(toInternalPath("/t/projects")).toBe(`/w/${WS}/a/${APP}/t/projects`);
    expect(firstUnresolvedRef(toInternalPath("/t/projects"))).toEqual({
      kind: "table",
      ref: "projects",
      workspaceId: WS,
      applicationId: APP,
    });
    expect(toPublicPath(`/w/${WS}/a/${APP}/t/${TABLE}`)).toBe(`/t/${TABLE}`);
  });

  it("does not touch another workspace's addresses, or pages that are nobody's", () => {
    learnEverything();
    rememberHost({ workspaceId: WS, appId: null });
    const elsewhere = "ws_01m7bhnnnmer79r6m8pt8crgv8";
    expect(toPublicPath(`/w/${elsewhere}/settings`)).toBe(`/w/${elsewhere}/settings`);
    expect(toPublicPath(`/open/${elsewhere}/${APP}`)).toBe(`/open/${elsewhere}/${APP}`);
    expect(toPublicPath("/account")).toBe("/account");
  });

  describe("the public pages (B122)", () => {
    const OTHER = "app_01m7bhpg2zfevr9nq74gs0xe4t";

    it("on an app's domain are the word alone", () => {
      learnEverything();
      rememberHost({ workspaceId: WS, appId: APP });
      expect(toPublicPath(`/open/${WS}/${APP}`)).toBe("/open");
      expect(toPublicPath(`/portal/${WS}/${APP}`)).toBe("/portal");
      expect(toPublicPath(`/open/${WS}/${APP}/legal`)).toBe("/open/legal");
      expect(toInternalPath("/open")).toBe(`/open/${WS}/${APP}`);
      expect(toInternalPath("/portal")).toBe(`/portal/${WS}/${APP}`);
      expect(toInternalPath("/open/legal")).toBe(`/open/${WS}/${APP}/legal`);
      // The portal has no page under it, so there is no short one either.
      expect(toInternalPath("/portal/legal")).toBe("/portal/legal");
    });

    it("on an app's domain, another app of the workspace keeps the long address", () => {
      rememberWorkspaces([{ id: WS, slug: "acme" }]);
      rememberApplications(WS, [
        { id: APP, slug: "crm" },
        { id: OTHER, slug: "stock" },
      ]);
      rememberHost({ workspaceId: WS, appId: APP });
      expect(toPublicPath(`/open/${WS}/${OTHER}`)).toBe("/open/acme/stock");
      expect(toInternalPath("/open/acme/stock")).toBe(`/open/${WS}/${OTHER}`);
      // Two segments name nothing here: this host has one app and it is not named.
      expect(toInternalPath("/open/stock")).toBe("/open/stock");
    });

    it("on a workspace's domain name the app and not the workspace", () => {
      learnEverything();
      rememberHost({ workspaceId: WS, appId: null });
      expect(toPublicPath(`/open/${WS}/${APP}`)).toBe("/open/crm");
      expect(toPublicPath(`/portal/${WS}/${APP}`)).toBe("/portal/crm");
      expect(toInternalPath("/open/crm")).toBe(`/open/${WS}/${APP}`);
      expect(toInternalPath("/portal/crm")).toBe(`/portal/${WS}/${APP}`);
    });

    it("on a workspace's domain, read an app nobody has named yet by what was typed", () => {
      // A visitor's browser: the host's workspace is known, the app is a name
      // only the public lookup can turn into an id.
      rememberHost({ workspaceId: WS, appId: null });
      expect(toInternalPath("/open/crm")).toBe(`/open/${WS}/crm`);
      expect(firstUnresolvedRef(`/open/${WS}/crm`)).toEqual({
        kind: "application",
        ref: "crm",
        workspaceId: WS,
      });
      expect(toPublicPath(`/open/${WS}/${APP}`)).toBe(`/open/${APP}`);
      expect(hasNamesFor(`/open/${WS}/${APP}`)).toBe(false);
      rememberPublicApp({ workspaceId: WS, workspaceSlug: "acme", appId: APP, appSlug: "crm" });
      expect(toPublicPath(`/open/${WS}/${APP}`)).toBe("/open/crm");
      expect(hasNamesFor(`/open/${WS}/${APP}`)).toBe(true);
    });

    it("keeps the legal page long on a workspace's domain: three segments is the long address", () => {
      learnEverything();
      rememberHost({ workspaceId: WS, appId: null });
      expect(toPublicPath(`/open/${WS}/${APP}/legal`)).toBe("/open/acme/crm/legal");
      // …so three segments always read as workspace and app, even ending in "legal".
      expect(toInternalPath("/open/acme/crm")).toBe(`/open/${WS}/${APP}`);
      expect(toInternalPath("/open/crm/legal")).toBe("/open/crm/legal");
    });

    it("accepts the long address on either kind of domain, and names the short one", () => {
      learnEverything();
      rememberHost({ workspaceId: WS, appId: APP });
      expect(toInternalPath("/open/acme/crm")).toBe(`/open/${WS}/${APP}`);
      expect(canonicalAddress("/open/acme/crm")).toBe("/open");
      expect(canonicalAddress(`/portal/${WS}/${APP}`)).toBe("/portal");
      expect(canonicalAddress("/open")).toBeNull();
      rememberHost({ workspaceId: WS, appId: null });
      expect(canonicalAddress("/open/acme/crm")).toBe("/open/crm");
      expect(canonicalAddress("/open/crm")).toBeNull();
    });

    it("are as they were on the platform's own host", () => {
      learnEverything();
      rememberHost(null);
      expect(toPublicPath(`/open/${WS}/${APP}`)).toBe("/open/acme/crm");
      expect(toInternalPath("/open")).toBe("/open");
      expect(toInternalPath("/open/crm")).toBe("/open/crm");
    });
  });

  it("changes nothing on the platform's own host, asked or not", () => {
    learnEverything();
    const long = `/w/${WS}/a/${APP}/t/${TABLE}`;
    expect(toPublicPath(long)).toBe("/w/acme/a/crm/t/projects");
    expect(toInternalPath("/t/projects")).toBe("/t/projects");
    expect(toInternalPath("/")).toBe("/");
    expect(hostHomePath()).toBeNull();
    rememberHost(null);
    expect(toInternalPath("/")).toBe("/");
    expect(hostHomePath()).toBeNull();
    expect(toPublicPath(long)).toBe("/w/acme/a/crm/t/projects");
    expect(toInternalPath("/t/projects")).toBe("/t/projects");
    expect(toInternalPath("/settings")).toBe("/settings");
  });

  it("knows a possible short address by its first word, and nothing else as one", () => {
    for (const path of ["/t/projects", "/a/crm", "/settings", "/dashboards", "/pages/x"]) {
      expect(mayBeHostAddress(path)).toBe(true);
    }
    for (const path of ["/", "/account", "/templates", "/terms", "/w/acme", "/open/acme/crm"]) {
      expect(mayBeHostAddress(path)).toBe(false);
    }
    // A public address is known as short by being too short to be the long one.
    for (const path of ["/open", "/portal", "/open/crm", "/portal/crm", "/open/legal"]) {
      expect(mayBeHostAddress(path)).toBe(true);
    }
    for (const path of ["/open/acme/crm", "/portal/acme/crm", "/open/acme/crm/legal"]) {
      expect(mayBeHostAddress(path)).toBe(false);
    }
  });

  /**
   * The list of first words is closed (`HOST_ADDRESS_HEADS`), and the router's
   * paths are what it has to agree with. Read from the source because
   * importing the router imports every page of the app.
   */
  describe("and the router's own paths", () => {
    const source = readFileSync(join(import.meta.dirname, "router.tsx"), "utf8");
    const paths = [...source.matchAll(/^\s*path: "([^"]+)",$/gm)].map((match) => match[1]!);
    const workspaceHeads: readonly string[] = HOST_ADDRESS_HEADS.workspace;
    const applicationHeads: readonly string[] = HOST_ADDRESS_HEADS.application;

    it("are found at all", () => {
      expect(paths.length).toBeGreaterThan(25);
      expect(paths).toContain("/w/$workspaceId/a/$appId/t/$typeId");
    });

    it("every route inside a workspace or an app has a short address", () => {
      const underWorkspace = new Set<string>();
      const underApplication = new Set<string>();
      for (const path of paths) {
        const segments = path.split("/").filter(Boolean);
        if (segments[0] !== "w") continue;
        if (segments[2] === "a" && segments.length > 4) underApplication.add(segments[4]!);
        else if (segments.length > 2) underWorkspace.add(segments[2]!);
      }
      expect([...underWorkspace].sort()).toEqual([...workspaceHeads].sort());
      expect([...underApplication].sort()).toEqual([...applicationHeads].sort());
    });

    it("the public pages are exactly the three the short spelling knows", () => {
      // Told apart by length alone, so a route added under `/open` or
      // `/portal` changes what a short address can mean. This fails until
      // somebody has decided what.
      const publicPaths = paths.filter((path) => /^\/(open|portal)(\/|$)/.test(path));
      expect(publicPaths.sort()).toEqual([
        "/open/$workspaceId/$appId",
        "/open/$workspaceId/$appId/legal",
        "/portal/$workspaceId/$appId",
      ]);
    });

    it("no page of the product starts with a word a short address starts with", () => {
      const taken = new Set([...workspaceHeads, ...applicationHeads]);
      const roots = paths.map((path) => path.split("/").filter(Boolean)[0]).filter(Boolean);
      expect(roots.filter((root) => taken.has(root!))).toEqual([]);
    });
  });
});

describe("B156 — a public page asked for on the platform's host moves to the apps domain", () => {
  const found = {
    workspaceId: "ws_01m7bhnnnmer79r6m8pt8crgv7",
    workspaceSlug: "acme",
    appId: "app_01m7bhpg2zfevr9nq74gs0xe4s",
    appSlug: "crm",
    appsOrigin: "https://acme.apps.example.net",
  };

  it("goes to the short address there, keeping what follows the app", () => {
    expect(movedPublicAddress("/open/acme/crm", found, "https://simitless.example")).toBe(
      "https://acme.apps.example.net/open/crm",
    );
    expect(
      movedPublicAddress("/portal/old-acme/old-crm/records", found, "https://simitless.example"),
    ).toBe("https://acme.apps.example.net/portal/crm/records");
  });

  it("stays where there is no apps domain, or where it already is", () => {
    expect(
      movedPublicAddress("/open/acme/crm", { ...found, appsOrigin: null }, "https://x.example"),
    ).toBeNull();
    expect(movedPublicAddress("/open/acme/crm", found, "https://acme.apps.example.net")).toBeNull();
    expect(movedPublicAddress("/w/acme/a/crm", found, "https://simitless.example")).toBeNull();
  });
});
