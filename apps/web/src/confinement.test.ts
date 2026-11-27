import { describe, expect, it } from "vitest";
import { confinementOf, hostOf, isAccountPath } from "./confinement";

describe("whether a session is confined to a custom domain's workspace", () => {
  it("is, when the server says which workspace it is for", () => {
    expect(
      confinementOf({
        user: { id: "user_1" },
        session: { scopeWorkspaceId: "ws_1", scopeDomain: "crm.acme.com" },
      }),
    ).toEqual({ domain: "crm.acme.com" });
  });

  it("is not, for a session made on the platform's own host", () => {
    expect(
      confinementOf({ user: {}, session: { scopeWorkspaceId: null, scopeDomain: null } }),
    ).toBeNull();
    expect(confinementOf({ user: {}, session: {} })).toBeNull();
  });

  it("is not, for no session at all", () => {
    expect(confinementOf(null)).toBeNull();
    expect(confinementOf(undefined)).toBeNull();
  });
});

describe("the pages a confined session cannot use", () => {
  it("are the ones about the account, whatever follows", () => {
    for (const path of ["/account", "/notifications", "/invitations", "/admin", "/admin/users"]) {
      expect(isAccountPath(path), path).toBe(true);
    }
  });

  it("are not the workspace's own, nor the public ones", () => {
    for (const path of ["/", "/w/acme", "/w/acme/settings", "/open/acme/crm", "/accounting"]) {
      expect(isAccountPath(path), path).toBe(false);
    }
  });
});

describe("the platform's name in a sentence", () => {
  it("is its host, and empty when there is nothing to read", () => {
    expect(hostOf("https://apps.example.com/")).toBe("apps.example.com");
    expect(hostOf("http://localhost:5173")).toBe("localhost:5173");
    expect(hostOf("")).toBe("");
    expect(hostOf(null)).toBe("");
    expect(hostOf("not a url")).toBe("");
  });
});
