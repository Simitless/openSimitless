import { describe, expect, it } from "vitest";
import { homeFor } from "./hostTarget";

const WS = "ws_01m7bhnnnmer79r6m8pt8crgv7";
const APP = "app_01m7bhpg2zfevr9nq74gs0xe4s";
const member = { signedIn: true, memberOf: [WS] };
const stranger = { signedIn: true, memberOf: ["ws_01m7bhnnnmer79r6m8pt8crgv8"] };
const nobody = { signedIn: false, memberOf: [] };

describe("where the front door of a custom domain leads", () => {
  it("is left alone on a host that is not one", () => {
    expect(homeFor(null, member)).toBeNull();
    expect(homeFor(null, nobody)).toBeNull();
  });

  it("opens the app for somebody in the workspace", () => {
    expect(homeFor({ workspaceId: WS, appId: APP, publicPage: null }, member)).toEqual({
      to: "/w/$workspaceId/a/$appId",
      params: { workspaceId: WS, appId: APP },
    });
  });

  it("opens the workspace when the domain is the workspace's", () => {
    expect(homeFor({ workspaceId: WS, appId: null, publicPage: null }, member)).toEqual({
      to: "/w/$workspaceId",
      params: { workspaceId: WS },
    });
  });

  it("opens the app itself for a member even when it has a public page", () => {
    // Its makers work in it; the public page is for everybody else.
    expect(homeFor({ workspaceId: WS, appId: APP, publicPage: "open" }, member)?.to).toBe(
      "/w/$workspaceId/a/$appId",
    );
  });

  it("opens the public page for anybody not in the workspace", () => {
    for (const visitor of [nobody, stranger]) {
      expect(homeFor({ workspaceId: WS, appId: APP, publicPage: "open" }, visitor)?.to).toBe(
        "/open/$workspaceId/$appId",
      );
      expect(homeFor({ workspaceId: WS, appId: APP, publicPage: "portal" }, visitor)?.to).toBe(
        "/portal/$workspaceId/$appId",
      );
    }
  });

  it("leaves a signed-out visitor at the sign-in form when nothing is public", () => {
    expect(homeFor({ workspaceId: WS, appId: APP, publicPage: null }, nobody)).toBeNull();
    expect(homeFor({ workspaceId: WS, appId: null, publicPage: null }, nobody)).toBeNull();
  });

  it("shows a signed-in stranger the mapped place, not their own workspaces", () => {
    expect(homeFor({ workspaceId: WS, appId: null, publicPage: null }, stranger)?.to).toBe(
      "/w/$workspaceId",
    );
  });
});
