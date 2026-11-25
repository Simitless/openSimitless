import { describe, expect, it } from "vitest";
import { bareHost, type HostSite, publicPathOn, siteNames } from "./hostSite";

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
