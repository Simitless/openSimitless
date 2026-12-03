import { describe, expect, it } from "vitest";
import {
  domainForPortal,
  INVITED_AS,
  invitationLink,
  invitedRole,
  MAX_ADDRESSES,
  normaliseAddress,
  parseAddresses,
  portalUrl,
  provenAddresses,
  sortInvites,
} from "./portalInvitations";

describe("B147 — the addresses in what a maker pasted", () => {
  it("reads one to a line, commas, semicolons and tabs alike", () => {
    expect(
      parseAddresses(
        "a@example.test\nb@example.test, c@example.test;d@example.test\te@example.test",
      ),
    ).toEqual({
      addresses: [
        "a@example.test",
        "b@example.test",
        "c@example.test",
        "d@example.test",
        "e@example.test",
      ],
      invalid: [],
    });
  });

  it("reads a list as a mail program writes it, and drops the names", () => {
    expect(
      parseAddresses('Cass Jones <Cass@Example.test>, "Jones, Hal" <hal@example.test>'),
    ).toEqual({
      // The comma inside the quoted name separates nothing.
      addresses: ["cass@example.test", "hal@example.test"],
      invalid: [],
    });
  });

  it("stores an address trimmed and lower-cased, once", () => {
    expect(parseAddresses("  Cass@Example.TEST \n cass@example.test\nCASS@EXAMPLE.TEST")).toEqual({
      addresses: ["cass@example.test"],
      invalid: [],
    });
    expect(normaliseAddress("  Cass@Example.TEST ")).toBe("cass@example.test");
  });

  it("reports what is not an address rather than skipping it", () => {
    const parsed = parseAddresses("cass.example.test\nhal@example.test\nnot an address\nx@");
    expect(parsed.addresses).toEqual(["hal@example.test"]);
    expect(parsed.invalid).toEqual(["cass.example.test", "not an address", "x@"]);
  });

  it("reads an address out of a line that says more", () => {
    expect(parseAddresses("Cass (purchasing) cass@example.test").addresses).toEqual([
      "cass@example.test",
    ]);
    // Wrapped as a spreadsheet cell or a sentence would wrap it.
    expect(parseAddresses(`"cass@example.test"\n(hal@example.test).`).addresses).toEqual([
      "cass@example.test",
      "hal@example.test",
    ]);
  });

  it("takes a list as well as a text", () => {
    expect(parseAddresses(["a@example.test", "b@example.test; a@example.test"]).addresses).toEqual([
      "a@example.test",
      "b@example.test",
    ]);
    expect(parseAddresses("")).toEqual({ addresses: [], invalid: [] });
    expect(parseAddresses(" \n , ; ")).toEqual({ addresses: [], invalid: [] });
  });

  it("does not cut a long list short — the caller refuses it whole", () => {
    const many = Array.from({ length: MAX_ADDRESSES + 5 }, (_, index) => `c${index}@example.test`);
    expect(parseAddresses(many.join("\n")).addresses).toHaveLength(MAX_ADDRESSES + 5);
  });
});

describe("B147 — which addresses an account has proved", () => {
  it("counts the sign-in address only once it is verified", () => {
    expect(provenAddresses({ email: "Cass@Example.test", emailVerified: true }, [])).toEqual([
      "cass@example.test",
    ]);
    // Signing up with somebody's address is not being them.
    expect(provenAddresses({ email: "cass@example.test", emailVerified: false }, [])).toEqual([]);
    expect(provenAddresses({ email: "cass@example.test", emailVerified: null }, [])).toEqual([]);
    expect(provenAddresses({ email: "cass@example.test" }, [])).toEqual([]);
  });

  it("counts verified secondary addresses, each once", () => {
    expect(
      provenAddresses({ email: "cass@example.test", emailVerified: true }, [
        "Cass@Work.test",
        "cass@example.test",
      ]),
    ).toEqual(["cass@example.test", "cass@work.test"]);
    // An unverified sign-in address does not take the proved ones with it.
    expect(
      provenAddresses({ email: "cass@example.test", emailVerified: false }, ["cass@work.test"]),
    ).toEqual(["cass@work.test"]);
  });

  it("is nothing for no account", () => {
    expect(provenAddresses(null, [])).toEqual([]);
    expect(provenAddresses(undefined, [""])).toEqual([]);
  });
});

describe("B147 — the role an invitation gives", () => {
  it("is an organisation's admin only for the exact word", () => {
    expect(invitedRole("admin")).toBe("admin");
    for (const other of ["member", "portal", "Admin", "owner", "", null, undefined, 1, {}]) {
      expect(invitedRole(other), String(other)).toBe("member");
    }
  });
});

describe("B147 — where a portal's link is written", () => {
  const at = (iso: string) => new Date(iso);
  const address = {
    workspaceId: "ws_1",
    workspaceSlug: "acme",
    appId: "app_1",
    appSlug: "clients",
  };

  it("prefers the app's own domain, then the workspace's, then the platform", () => {
    const domains = [
      { domain: "acme.test", appId: null, verifiedAt: at("2026-01-01") },
      { domain: "clients.acme.test", appId: "app_1", verifiedAt: at("2026-06-01") },
      { domain: "other.acme.test", appId: "app_2", verifiedAt: at("2025-01-01") },
    ];
    expect(domainForPortal(domains, "app_1")?.domain).toBe("clients.acme.test");
    // Another app of the workspace: its own domain is not this one's.
    expect(domainForPortal(domains, "app_3")?.domain).toBe("acme.test");
    expect(domainForPortal([domains[2]!], "app_1")).toBeNull();
    expect(domainForPortal([], "app_1")).toBeNull();
  });

  it("never writes a link on a domain that is not proved", () => {
    expect(
      domainForPortal([{ domain: "clients.acme.test", appId: "app_1", verifiedAt: null }], "app_1"),
    ).toBeNull();
  });

  it("of several, takes the one proved first", () => {
    const domains = [
      { domain: "new.acme.test", appId: "app_1", verifiedAt: at("2026-06-01") },
      { domain: "old.acme.test", appId: "app_1", verifiedAt: at("2026-01-01") },
    ];
    expect(domainForPortal(domains, "app_1")?.domain).toBe("old.acme.test");
  });

  it("writes the address the web app reads back on each kind of host", () => {
    expect(portalUrl({ origin: "https://app.simitless.test/", site: null, address })).toBe(
      "https://app.simitless.test/portal/acme/clients",
    );
    expect(
      portalUrl({
        origin: "https://clients.acme.test",
        site: { workspaceId: "ws_1", appId: "app_1" },
        address,
      }),
    ).toBe("https://clients.acme.test/portal");
    expect(
      portalUrl({
        origin: "https://acme.test:8443",
        site: { workspaceId: "ws_1", appId: null },
        address,
      }),
    ).toBe("https://acme.test:8443/portal/clients");
  });
});

describe("B147 — the link in the invitation", () => {
  it("is the portal's address, with who it is for after the #", () => {
    const link = invitationLink("https://clients.acme.test/portal", "cass+orders@example.test");
    expect(link).toBe(
      `https://clients.acme.test/portal#${INVITED_AS}=cass%2Borders%40example.test`,
    );
    const url = new URL(link);
    // Nothing a server is sent: no query, and the path is the portal's own.
    expect(url.search).toBe("");
    expect(url.pathname).toBe("/portal");
    expect(new URLSearchParams(url.hash.slice(1)).get(INVITED_AS)).toBe("cass+orders@example.test");
  });

  it("carries nothing worth stealing", () => {
    // The whole of it is the portal's address and the address it went to.
    const link = invitationLink("https://app.simitless.test/portal/acme/clients", "c@example.test");
    expect(link.replace("https://app.simitless.test/portal/acme/clients", "")).toBe(
      "#as=c%40example.test",
    );
  });
});

describe("B147 — what there is to do for each address", () => {
  it("invites the new, leaves the invited, and does not invite somebody already in", () => {
    expect(
      sortInvites(["new@example.test", "pending@example.test", "in@example.test"], {
        pending: new Set(["pending@example.test"]),
        withAccess: new Set(["in@example.test"]),
      }),
    ).toEqual({
      invited: ["new@example.test"],
      already: ["pending@example.test"],
      hasAccess: ["in@example.test"],
    });
  });

  it("says somebody is in, where they are both in and invited", () => {
    // A leftover invitation for somebody who then arrived another way.
    expect(
      sortInvites(["both@example.test"], {
        pending: new Set(["both@example.test"]),
        withAccess: new Set(["both@example.test"]),
      }),
    ).toEqual({ invited: [], already: [], hasAccess: ["both@example.test"] });
  });
});
