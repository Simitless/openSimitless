import type { FastifyRequest } from "fastify";
import { describe, expect, it } from "vitest";
import {
  resolveRequestZone,
  resolveScopeZone,
  ZONE_HEADER,
  zoneIn,
  zoneOfHeader,
} from "./requestZone";

/** Just enough of a request for the header reader. */
const withHeader = (value: string | string[] | undefined): FastifyRequest =>
  ({ headers: value === undefined ? {} : { [ZONE_HEADER]: value } }) as unknown as FastifyRequest;

describe("the zone a request declares", () => {
  it("takes a real IANA name", () => {
    expect(zoneOfHeader(withHeader("Europe/Paris"))).toBe("Europe/Paris");
    expect(zoneOfHeader(withHeader("UTC"))).toBe("UTC");
  });

  it("ignores anything that is not one", () => {
    // The header is client-supplied, so it is validated rather than trusted.
    // An unrecognised name falls through to the next step of the chain
    // instead of reaching `Intl` and throwing on every filtered query.
    expect(zoneOfHeader(withHeader("Not/AZone"))).toBeNull();
    expect(zoneOfHeader(withHeader(""))).toBeNull();
    expect(zoneOfHeader(withHeader("../../etc/passwd"))).toBeNull();
    expect(zoneOfHeader(withHeader(undefined))).toBeNull();
  });

  it("takes the first of a repeated header rather than the array", () => {
    expect(zoneOfHeader(withHeader(["Asia/Tokyo", "Europe/Paris"]))).toBe("Asia/Tokyo");
  });
});

describe("resolveRequestZone — the reader's own question", () => {
  it("follows the header, because where the reader is decides the answer", async () => {
    expect(await resolveRequestZone(withHeader("Asia/Tokyo"), undefined)).toBe("Asia/Tokyo");
  });

  it("falls back to UTC, never to the host's own zone", async () => {
    // `process.env.TZ` is a deployment accident. Letting it decide would make
    // the same query return different rows on two machines running one build.
    expect(await resolveRequestZone(withHeader(undefined), undefined)).toBe("UTC");
    expect(await resolveRequestZone(withHeader("Mars/Olympus"), undefined)).toBe("UTC");
  });
});

describe("resolveScopeZone — a rule about what someone may see", () => {
  /**
   * The security property, and it is structural rather than defensive: this
   * function does not take a request at all, so a saved access rule *cannot*
   * be evaluated in a zone the viewer chose. Given a rule like "only records
   * dated before today", a viewer who could move the day boundary east would
   * be handed rows the rule exists to withhold — a client deciding the bounds
   * of its own authorization.
   */
  it("cannot see a header, by signature", async () => {
    expect(await resolveScopeZone(undefined)).toBe("UTC");
    // The call that would leak it does not typecheck, which is the point:
    // there is no argument to pass a request through.
    expect(resolveScopeZone.length).toBe(1);
  });
});

describe("zoneIn — a workspace's zone out of the sweep's map", () => {
  it("is the workspace's own, or UTC for one that has none", () => {
    // `workspaceZones` leaves out a workspace with no zone, or one the runtime
    // does not know, so absent is the only case left to answer.
    const zones = new Map([["ws_a", "Asia/Kolkata"]]);
    expect(zoneIn(zones, "ws_a")).toBe("Asia/Kolkata");
    expect(zoneIn(zones, "ws_b")).toBe("UTC");
  });
});
