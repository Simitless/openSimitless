import { describe, expect, it } from "vitest";
import { checkDomainReach, judgeReach, REACH_PATH, reachColumns, reachProof } from "./domainReach";
import { pacer } from "./domains";

/**
 * B124. "Verified" says a name is theirs. This is the other question — does
 * it come here — and the cases are the ways it can fail to, because each one
 * sends the owner to a different place to fix it.
 */

const proof = reachProof("crm.acme.com", "a-secret");

describe("what only this deployment can answer", () => {
  it("is different for every name, and for every deployment", () => {
    expect(proof).toMatch(/^[0-9a-f]{64}$/);
    expect(reachProof("crm.acme.com", "a-secret")).toBe(proof);
    expect(reachProof("shop.acme.com", "a-secret")).not.toBe(proof);
    // Another deployment of the same software, pointed at by mistake.
    expect(reachProof("crm.acme.com", "another-secret")).not.toBe(proof);
  });

  it("is asked for under /api/, which every proxy already sends to the server", () => {
    expect(REACH_PATH.startsWith("/api/public/")).toBe(true);
  });
});

describe("reading the answer from the name", () => {
  it("is here when the proof comes back", () => {
    expect(judgeReach({ ok: true, status: 200, text: `${proof}\n` }, proof)).toEqual({
      reached: true,
    });
  });

  it("is somebody else's site when a page comes back that is not the proof", () => {
    // A registrar's parking page answers 200 to every path.
    const parked = judgeReach({ ok: true, status: 200, text: "<html>Coming soon</html>" }, proof);
    expect(parked).toEqual({
      reached: false,
      detail: "another site answers on this name, not this one",
    });
    // …and so does another deployment, with its own proof.
    const other = reachProof("crm.acme.com", "another-secret");
    expect(judgeReach({ ok: true, status: 200, text: other }, proof).reached).toBe(false);
  });

  it("says the status when the name refuses", () => {
    expect(judgeReach({ ok: false, status: 404, text: "" }, proof)).toEqual({
      reached: false,
      detail: "the name answered with HTTP 404",
    });
    // A redirect is not followed: it is somebody else's server speaking.
    expect(judgeReach({ ok: false, status: 301, text: "" }, proof).reached).toBe(false);
  });
});

describe("asking the name", () => {
  const answering = (text: string) => async (url: string | URL) => ({
    ok: true,
    status: 200,
    url: String(url),
    headers: new Headers(),
    text,
  });
  const open = async () => {};

  it("asks over https, at the path, and follows no redirect", async () => {
    const asked: { url: string; maxRedirects?: number }[] = [];
    const result = await checkDomainReach(
      "crm.acme.com",
      async (url, init) => {
        asked.push({ url: String(url), maxRedirects: init?.maxRedirects });
        return answering(reachProof("crm.acme.com"))(url);
      },
      open,
    );
    expect(asked).toEqual([{ url: `https://crm.acme.com${REACH_PATH}`, maxRedirects: 0 }]);
    expect(result).toEqual({ reached: true });
  });

  it("turns every failure into a reason, and throws none", async () => {
    const dead = await checkDomainReach(
      "crm.acme.com",
      async () => {
        throw new Error("getaddrinfo ENOTFOUND crm.acme.com");
      },
      open,
    );
    expect(dead).toEqual({
      reached: false,
      detail: "no answer from the name: getaddrinfo ENOTFOUND crm.acme.com",
    });
  });

  it("does not ask at all when the name is an internal address", async () => {
    let asked = false;
    const result = await checkDomainReach(
      "intranet.acme.com",
      async (url) => {
        asked = true;
        return answering("")(url);
      },
      async () => {
        throw new Error("destination is not a public address");
      },
    );
    expect(asked).toBe(false);
    expect(result.reached).toBe(false);
  });
});

describe("what a check records", () => {
  const at = new Date("2026-11-26T02:15:00Z");

  it("clears the reason when the name was reached, and keeps it when not", () => {
    expect(reachColumns({ reached: true }, at)).toEqual({ reachCheckedAt: at, reachError: null });
    expect(reachColumns({ reached: false, detail: "no answer" }, at)).toEqual({
      reachCheckedAt: at,
      reachError: "no answer",
    });
  });

  it("is only ever these two columns: a check cannot touch the verification", () => {
    expect(Object.keys(reachColumns({ reached: false, detail: "x" }, at)).sort()).toEqual([
      "reachCheckedAt",
      "reachError",
    ]);
  });
});

describe("pacing the nightly checks", () => {
  it("lets the first through, then spaces the rest by the interval", async () => {
    let now = 1000;
    const slept: number[] = [];
    const pace = pacer(
      1000,
      () => now,
      async (ms) => {
        slept.push(ms);
        now += ms;
      },
    );
    await pace(); // first: no wait
    now += 300; // the check itself took 300 ms
    await pace(); // waits out the rest of the second
    now += 2500; // a slow one
    await pace(); // already late: no wait
    expect(slept).toEqual([700]);
  });
});
