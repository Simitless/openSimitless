import { describe, expect, it } from "vitest";
import { type Claim, type PortalFacts, portalView, shouldClaim } from "./portalAccess";

/** Somebody signed in, at a portal that exists, whose access has not been read. */
const arrived: PortalFacts = {
  sessionPending: false,
  signedIn: true,
  metaLoading: false,
  portalExists: true,
  accessLoaded: false,
  accessRefusedWith: null,
  claim: "idle",
};
const signedOut: PortalFacts = { ...arrived, signedIn: false };

describe("what a portal's page shows", () => {
  it("nothing, while the session or the portal's description is still being read", () => {
    expect(portalView({ ...arrived, sessionPending: true })).toBe("loading");
    expect(portalView({ ...arrived, metaLoading: true })).toBe("loading");
    expect(portalView({ ...signedOut, metaLoading: true })).toBe("loading");
  });

  it("the sign-in card to somebody who is not signed in", () => {
    expect(portalView(signedOut)).toBe("sign-in");
    // Even when the portal's description could not be read: the card is the
    // way in, and it says what it can.
    expect(portalView({ ...signedOut, portalExists: undefined })).toBe("sign-in");
  });

  it("that there is no portal here, to anybody, signed in or not", () => {
    expect(portalView({ ...signedOut, portalExists: false })).toBe("unavailable");
    expect(portalView({ ...arrived, portalExists: false })).toBe("unavailable");
    expect(portalView({ ...arrived, portalExists: false, accessRefusedWith: 403 })).toBe(
      "unavailable",
    );
  });

  it("the portal, once my access has been read", () => {
    expect(portalView({ ...arrived, accessLoaded: true })).toBe("portal");
    expect(portalView({ ...arrived, accessLoaded: true, claim: "granted" })).toBe("portal");
  });
});

describe("somebody who is signed in", () => {
  it("is never shown the sign-in card while their access is being worked out", () => {
    const told = { ...arrived, accessRefusedWith: 403 };
    // Reading it; told no and not yet asked to be let in; asking.
    expect(portalView(arrived)).toBe("loading");
    expect(portalView({ ...told, claim: "idle" })).toBe("loading");
    expect(portalView({ ...told, claim: "asking" })).toBe("loading");
  });

  it("is told so when the portal has not let them in and will not", () => {
    expect(portalView({ ...arrived, accessRefusedWith: 403, claim: "refused" })).toBe("no-access");
  });

  it("is told so too if being granted access did not, after all, give any", () => {
    // Granted, read again, and still refused. Not a loop and not a spinner.
    expect(portalView({ ...arrived, accessRefusedWith: 403, claim: "granted" })).toBe("no-access");
  });

  it("is never shown the sign-in card for being refused, whatever else is true", () => {
    for (const claim of ["idle", "asking", "granted", "refused"] satisfies Claim[]) {
      for (const portalExists of [true, undefined]) {
        const view = portalView({ ...arrived, accessRefusedWith: 403, claim, portalExists });
        expect(view, `${claim} ${portalExists}`).not.toBe("sign-in");
      }
    }
  });

  it("is asked to sign in when the server no longer knows their session", () => {
    expect(portalView({ ...arrived, accessRefusedWith: 401 })).toBe("sign-in");
  });

  it("is not told they have no access when the page could not find out", () => {
    // No answer at all, or the server's own failure.
    for (const status of [0, 500, 502, 503]) {
      for (const claim of ["idle", "refused"] satisfies Claim[]) {
        expect(portalView({ ...arrived, accessRefusedWith: status, claim }), String(status)).toBe(
          "failed",
        );
      }
    }
  });
});

describe("asking to be granted access", () => {
  it("is done once, by somebody signed in who has been told no", () => {
    expect(shouldClaim({ signedIn: true, accessRefusedWith: 403, claim: "idle" })).toBe(true);
  });

  it("is not done again", () => {
    for (const claim of ["asking", "granted", "refused"] satisfies Claim[]) {
      expect(shouldClaim({ signedIn: true, accessRefusedWith: 403, claim }), claim).toBe(false);
    }
  });

  it("is not done by somebody signed out, or before they have been told no, or for a failure", () => {
    expect(shouldClaim({ signedIn: false, accessRefusedWith: 403, claim: "idle" })).toBe(false);
    expect(shouldClaim({ signedIn: true, accessRefusedWith: null, claim: "idle" })).toBe(false);
    expect(shouldClaim({ signedIn: true, accessRefusedWith: 500, claim: "idle" })).toBe(false);
    expect(shouldClaim({ signedIn: true, accessRefusedWith: 401, claim: "idle" })).toBe(false);
  });
});
