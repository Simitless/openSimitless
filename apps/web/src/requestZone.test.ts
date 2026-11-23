import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, inZone, setReaderZone } from "./api";

/**
 * #398 — which zone a request says it is asked in.
 *
 * The reader's own zone goes on everything; a switched view's goes only on the
 * calls that view makes inside `inZone`. Until #398 the switcher wrote one
 * module-level zone that every later request carried, so a table switched to
 * Tokyo left the whole tab asking in Tokyo.
 */
describe("the zone a request declares", () => {
  const sent: (string | undefined)[] = [];

  beforeEach(() => {
    sent.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_path: string, init?: RequestInit) => {
        sent.push((init?.headers as Record<string, string> | undefined)?.["X-Time-Zone"]);
        return new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
      }),
    );
    setReaderZone("America/Vancouver");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setReaderZone(null);
  });

  it("is the reader's own zone by default", async () => {
    await api.workspaces();
    expect(sent).toEqual(["America/Vancouver"]);
  });

  it("is a view's zone inside inZone, and the reader's again straight after", async () => {
    await inZone("Asia/Tokyo", () => api.workspaces());
    await api.workspaces();
    expect(sent).toEqual(["Asia/Tokyo", "America/Vancouver"]);
  });

  it("does not leak into a request started while the scoped one is in flight", async () => {
    // The scoped call is still waiting on its response when the other starts:
    // the zone belongs to the call, not to the time it takes.
    const scoped = inZone("Asia/Tokyo", () => api.workspaces());
    const other = api.workspaces();
    await Promise.all([scoped, other]);
    expect(sent).toEqual(["Asia/Tokyo", "America/Vancouver"]);
  });

  it("nests, and unwinds when a call throws", async () => {
    await inZone("Asia/Tokyo", () => inZone("Europe/Paris", () => api.workspaces()));
    expect(() =>
      inZone("Asia/Tokyo", () => {
        throw new Error("before any request");
      }),
    ).toThrow();
    await api.workspaces();
    expect(sent).toEqual(["Europe/Paris", "America/Vancouver"]);
  });

  it("follows the device when no zone is remembered, and ignores one that is not a zone", async () => {
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    setReaderZone(null);
    await api.workspaces();
    setReaderZone("Mars/Olympus_Mons");
    await api.workspaces();
    expect(sent).toEqual([device, device]);
  });
});
