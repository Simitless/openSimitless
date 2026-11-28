import { describe, expect, it } from "vitest";
import {
  beginHref,
  forgetPending,
  PENDING_TTL_MS,
  readAsk,
  rememberPending,
  takePending,
} from "./handover";

/** A `sessionStorage` that is a map, so a test can look inside. */
function store(initial: Record<string, string> = {}) {
  const kept = new Map(Object.entries(initial));
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

const ADDRESS = "/handover?domain=apps.acme.com&state=h4shh4shh4shh4sh&to=%2Ft%2Fcustomers";

describe("the link on a custom domain's sign-in page", () => {
  it("is the domain's own begin route, carrying where to come back to", () => {
    const href = beginHref("/t/customers?view=open");
    expect(href.startsWith("/api/auth/domain/begin?")).toBe(true);
    expect(new URLSearchParams(href.split("?")[1]).get("to")).toBe("/t/customers?view=open");
  });
});

describe("the link in a custom domain's prompt for a proof", () => {
  it("is the same route, asking to come back recently verified", () => {
    const query = new URLSearchParams(beginHref("/a/crm", { proof: true }).split("?")[1]);
    expect(query.get("to")).toBe("/a/crm");
    expect(query.get("proof")).toBe("1");
    // An ordinary sign-in does not ask.
    expect(beginHref("/a/crm")).not.toContain("proof");
  });
});

describe("what the platform's page was asked", () => {
  it("is read from its address", () => {
    expect(readAsk(ADDRESS.slice("/handover".length))).toEqual({
      domain: "apps.acme.com",
      state: "h4shh4shh4shh4sh",
      to: "/t/customers",
      proof: false,
    });
  });

  it("says a proof is wanted when the domain asked for one, and only then", () => {
    expect(readAsk("?domain=apps.acme.com&state=h4sh&proof=1")?.proof).toBe(true);
    for (const not of ["", "&proof=0", "&proof=true", "&proof="]) {
      expect(readAsk(`?domain=apps.acme.com&state=h4sh${not}`)?.proof, not).toBe(false);
    }
  });

  it("lands on the front page when nobody said where", () => {
    expect(readAsk("?domain=apps.acme.com&state=h4sh")?.to).toBe("/");
  });

  it("is nothing without a domain or without a state", () => {
    expect(readAsk("")).toBeNull();
    expect(readAsk("?domain=apps.acme.com")).toBeNull();
    expect(readAsk("?state=h4sh&to=/")).toBeNull();
  });
});

describe("a hand-over interrupted by a sign-in that leaves the page", () => {
  it("is picked up afterwards, once", () => {
    const kept = store();
    rememberPending(ADDRESS, kept, 1_000);
    expect(takePending(kept, 2_000)).toBe(ADDRESS);
    // Coming back to the front door later does not send the person off again.
    expect(takePending(kept, 3_000)).toBeNull();
  });

  it("is not picked up after a sign-in's worth of time", () => {
    const kept = store();
    rememberPending(ADDRESS, kept, 1_000);
    expect(takePending(kept, 1_000 + PENDING_TTL_MS + 1)).toBeNull();
    // And is gone, not waiting for a clock to be set back.
    expect(kept.kept.size).toBe(0);
  });

  it("can be forgotten without being used", () => {
    const kept = store();
    rememberPending(ADDRESS, kept, 1_000);
    forgetPending(kept);
    expect(takePending(kept, 2_000)).toBeNull();
  });

  it("only ever remembers the hand-over page", () => {
    const kept = store();
    for (const not of [
      "/account",
      "https://evil.example/handover?domain=a&state=b",
      "//evil.example/handover?domain=a&state=b",
      "/handover",
      "/handover?domain=apps.acme.com",
    ]) {
      rememberPending(not, kept, 1_000);
      expect(kept.kept.size, not).toBe(0);
    }
  });

  it("only ever sends a tab back to the hand-over page, whatever was stored", () => {
    for (const address of ["https://evil.example/", "//evil.example", "/account", 7, null]) {
      const kept = store({
        "simitless.pendingHandover": JSON.stringify({ at: 1_000, address }),
      });
      expect(takePending(kept, 2_000), String(address)).toBeNull();
    }
    expect(takePending(store({ "simitless.pendingHandover": "not json" }), 2_000)).toBeNull();
    expect(
      takePending(
        store({ "simitless.pendingHandover": JSON.stringify({ address: ADDRESS }) }),
        2_000,
      ),
    ).toBeNull();
  });

  it("does not break a page whose storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => rememberPending(ADDRESS, blocked, 1_000)).not.toThrow();
    expect(takePending(blocked, 2_000)).toBeNull();
    expect(() => forgetPending(blocked)).not.toThrow();
  });
});
