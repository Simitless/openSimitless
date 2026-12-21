import { describe, expect, it } from "vitest";
import {
  addressOnAppsDomain,
  appsDomainLabel,
  appsOriginOf,
  bareHost,
  type HostSite,
  longPublicAddress,
  publicPathOn,
  siteNames,
} from "./hostSite";

const WS = "ws_01m7bhnnnmer79r6m8pt8crgv7";
const APP = "app_01m7bhpg2zfevr9nq74gs0xe4s";
const OTHER_APP = "app_01m7bhpg2zfevr9nq74gs0xe4t";
const OTHER_WS = "ws_01m7bhnnnmer79r6m8pt8crgv8";

const address = { workspaceId: WS, workspaceSlug: "acme", appId: APP, appSlug: "crm" };
const workspaceSite: HostSite = { workspaceId: WS, appId: null };
const appSite: HostSite = { workspaceId: WS, appId: APP };

describe("which apps a custom domain is a name for", () => {
  it("is none at all on the platform's own host", () => {
    expect(siteNames(null, address)).toBe(false);
  });

  it("is every app of the workspace on the workspace's domain", () => {
    expect(siteNames(workspaceSite, address)).toBe(true);
    expect(siteNames(workspaceSite, { workspaceId: WS, appId: OTHER_APP })).toBe(true);
    expect(siteNames(workspaceSite, { workspaceId: OTHER_WS, appId: APP })).toBe(false);
  });

  it("is the one app on an app's domain", () => {
    expect(siteNames(appSite, address)).toBe(true);
    expect(siteNames(appSite, { workspaceId: WS, appId: OTHER_APP })).toBe(false);
    expect(siteNames(appSite, { workspaceId: OTHER_WS, appId: APP })).toBe(false);
  });
});

describe("the address of a public page on a host", () => {
  it("is in full on the platform's own host", () => {
    expect(publicPathOn(null, "open", address)).toBe("/open/acme/crm");
    expect(publicPathOn(null, "portal", address)).toBe("/portal/acme/crm");
  });

  it("is the word alone on the app's own domain", () => {
    expect(publicPathOn(appSite, "open", address)).toBe("/open");
    expect(publicPathOn(appSite, "portal", address)).toBe("/portal");
  });

  it("names the app, not the workspace, on the workspace's domain", () => {
    expect(publicPathOn(workspaceSite, "open", address)).toBe("/open/crm");
    expect(publicPathOn(workspaceSite, "portal", address)).toBe("/portal/crm");
  });

  it("is in full for an app the host does not name", () => {
    // Reachable there, as everything is on every host, but not that host's.
    expect(publicPathOn(appSite, "open", { ...address, appId: OTHER_APP, appSlug: "stock" })).toBe(
      "/open/acme/stock",
    );
    expect(publicPathOn({ workspaceId: OTHER_WS, appId: null }, "open", address)).toBe(
      "/open/acme/crm",
    );
  });
});

describe("the bare host of an origin", () => {
  it("drops the scheme, the port and anything after", () => {
    expect(bareHost("https://Apps.Example.com")).toBe("apps.example.com");
    expect(bareHost("http://localhost:5173/")).toBe("localhost");
    expect(bareHost("crm.acme.com:8443")).toBe("crm.acme.com");
    expect(bareHost(" https://apps.example.com/welcome ")).toBe("apps.example.com");
  });
});

describe("B156 — which workspace a host on the apps domain names", () => {
  const apps = "apps.example.net";

  it("is the one label in front of the apps domain", () => {
    expect(appsDomainLabel("acme.apps.example.net", apps)).toBe("acme");
    expect(appsDomainLabel("acme-2.apps.example.net", apps)).toBe("acme-2");
  });

  it("is nobody for the apps domain itself, a deeper name or another domain", () => {
    expect(appsDomainLabel("apps.example.net", apps)).toBeNull();
    expect(appsDomainLabel("a.acme.apps.example.net", apps)).toBeNull();
    expect(appsDomainLabel("acme.example.net", apps)).toBeNull();
    // A suffix that is not at a dot is not the apps domain.
    expect(appsDomainLabel("acmeapps.example.net", apps)).toBeNull();
  });

  it("is nobody for a name kept for the operator, or one no slug could be", () => {
    expect(appsDomainLabel("www.apps.example.net", apps)).toBeNull();
    expect(appsDomainLabel("mail.apps.example.net", apps)).toBeNull();
    expect(appsDomainLabel("-acme.apps.example.net", apps)).toBeNull();
    expect(appsDomainLabel("ac_me.apps.example.net", apps)).toBeNull();
    expect(appsDomainLabel(`${"a".repeat(64)}.apps.example.net`, apps)).toBeNull();
  });

  it("is nobody at all where the deployment has no apps domain", () => {
    expect(appsDomainLabel("acme.apps.example.net", "")).toBeNull();
    expect(appsOriginOf("acme", "", "https://simitless.example")).toBeNull();
  });

  it("is served with the platform's scheme and port", () => {
    expect(appsOriginOf("acme", apps, "https://simitless.example")).toBe(
      "https://acme.apps.example.net",
    );
    expect(appsOriginOf("acme", apps, "http://localhost:5173")).toBe(
      "http://acme.apps.example.net:5173",
    );
    expect(appsOriginOf("www", apps, "https://simitless.example")).toBeNull();
  });
});

describe("B156 — a long public address moves to the apps domain", () => {
  const origin = "https://acme.apps.example.net";

  it("takes the address apart", () => {
    expect(longPublicAddress("/open/acme/crm/t/customers?x=1")).toEqual({
      locale: "",
      surface: "open",
      workspaceRef: "acme",
      appRef: "crm",
      rest: "/t/customers",
      search: "?x=1",
    });
    expect(longPublicAddress("/fr/portal/acme/crm")).toMatchObject({
      locale: "/fr",
      surface: "portal",
      rest: "",
    });
  });

  it("is not the short form a workspace's host gives, nor any other page", () => {
    expect(longPublicAddress("/open/crm")).toBeNull();
    expect(longPublicAddress("/w/acme/a/crm")).toBeNull();
    expect(longPublicAddress("/open/%E0%A4%A/crm")).toBeNull();
  });

  it("keeps the locale, everything after the app and the query, under the current slug", () => {
    const parts = longPublicAddress("/fr/open/old-acme/old-crm/t/customers?x=1")!;
    expect(addressOnAppsDomain(parts, address, origin)).toBe(
      "https://acme.apps.example.net/fr/open/crm/t/customers?x=1",
    );
    expect(addressOnAppsDomain(longPublicAddress("/portal/acme/crm")!, address, origin)).toBe(
      "https://acme.apps.example.net/portal/crm",
    );
  });
});
