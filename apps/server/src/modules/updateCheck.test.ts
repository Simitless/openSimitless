import { afterEach, describe, expect, it, vi } from "vitest";
import {
  compareVersions,
  runUpdateCheck,
  startUpdateCheck,
  stopUpdateCheck,
  updateCheckHeaders,
  updateState,
  updateVerdict,
} from "./updateCheck";

const AT = "2026-12-21T10:00:00.000Z";
const on = { enabled: true, endpoint: "https://simitless.org/latest.json", version: "0.1.0" };
const off = { ...on, enabled: false };

afterEach(() => {
  stopUpdateCheck();
  vi.useRealTimers();
});

describe("B151 — compareVersions", () => {
  it("orders releases part by part, as numbers", () => {
    expect(compareVersions("0.1.0", "0.2.0")).toBe(-1);
    expect(compareVersions("0.10.0", "0.9.9")).toBe(1);
    expect(compareVersions("1.0.0", "v1.0.0")).toBe(0);
  });

  it("puts a pre-release before its release", () => {
    expect(compareVersions("1.0.0-rc.1", "1.0.0")).toBe(-1);
    expect(compareVersions("1.0.0-rc.1", "1.0.0-rc.2")).toBe(-1);
  });

  it("does not compare what is not a version", () => {
    expect(compareVersions("dev", "0.2.0")).toBeNull();
    expect(compareVersions("0.1.0", "latest")).toBeNull();
  });
});

describe("B151 — what leaves the server", () => {
  it("is the running version in the user agent, and nothing else", () => {
    expect(updateCheckHeaders("0.1.0")).toEqual({
      accept: "application/json",
      "user-agent": "Simitless/0.1.0",
    });
  });
});

describe("B151 — updateVerdict", () => {
  it("is behind when a newer release exists, with its date and notes", () => {
    expect(
      updateVerdict(
        "0.1.0",
        { version: "v0.2.0", date: "2026-12-21", notes: "https://github.com/x/releases/v0.2.0" },
        AT,
      ),
    ).toEqual({
      status: "behind",
      latest: "0.2.0",
      date: "2026-12-21",
      security: false,
      notes: "https://github.com/x/releases/v0.2.0",
      checkedAt: AT,
    });
  });

  it("marks a security release, and a security fix the latest release only follows", () => {
    expect(updateVerdict("0.1.0", { version: "0.2.0", security: true }, AT)).toMatchObject({
      security: true,
    });
    // 0.2.0 fixed something; 0.3.0 did not. Somebody on 0.1.0 is missing the fix.
    expect(updateVerdict("0.1.0", { version: "0.3.0", lastSecurity: "0.2.0" }, AT)).toMatchObject({
      security: true,
    });
    // Somebody already on 0.2.0 is not.
    expect(updateVerdict("0.2.0", { version: "0.3.0", lastSecurity: "0.2.0" }, AT)).toMatchObject({
      security: false,
    });
  });

  it("is current when the running version is the latest, or ahead of it", () => {
    expect(updateVerdict("0.2.0", { version: "0.2.0" }, AT).status).toBe("current");
    expect(updateVerdict("0.3.0", { version: "0.2.0" }, AT).status).toBe("current");
  });

  it("never tells a dev build to upgrade", () => {
    expect(updateVerdict("dev", { version: "9.0.0" }, AT).status).toBe("current");
  });

  it("does not trust an answer it cannot read, nor a link that is not a web page", () => {
    expect(updateVerdict("0.1.0", { version: "newest" }, AT).status).toBe("failed");
    expect(updateVerdict("0.1.0", "<html>", AT).status).toBe("failed");
    expect(
      updateVerdict("0.1.0", { version: "0.2.0", notes: "javascript:alert(1)" }, AT).status,
    ).toBe("failed");
  });
});

describe("B151 — off means nothing is sent", () => {
  it("runUpdateCheck contacts no host when the setting is off", async () => {
    const fetchSpy = vi.fn();
    const state = await runUpdateCheck(off, fetchSpy as unknown as typeof fetch);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(state).toEqual({ status: "off" });
  });

  it("startUpdateCheck schedules nothing when the setting is off", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn();
    startUpdateCheck(off, fetchSpy as unknown as typeof fetch);
    await vi.advanceTimersByTimeAsync(3 * 24 * 60 * 60 * 1000);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(updateState()).toEqual({ status: "off" });
  });

  it("the shipped default is off", async () => {
    const { env } = await import("../config");
    // The test environment sets nothing, so this is the schema's default.
    expect(env.UPDATE_CHECK).toBe(false);
  });
});

describe("B151 — on", () => {
  it("asks a minute after boot, and remembers the answer", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn(async () => Response.json({ version: "0.2.0" }));
    startUpdateCheck(on, fetchSpy as unknown as typeof fetch);
    expect(updateState()).toEqual({ status: "pending" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://simitless.org/latest.json");
    expect(init.headers).toEqual({ accept: "application/json", "user-agent": "Simitless/0.1.0" });
    expect(init.method ?? "GET").toBe("GET");
    expect(init.body).toBeUndefined();
    expect(updateState()).toMatchObject({ status: "behind", latest: "0.2.0" });
  });

  it("reports a failure rather than throwing", async () => {
    const failing = vi.fn(async () => new Response("no", { status: 503 }));
    const state = await runUpdateCheck(on, failing as unknown as typeof fetch);
    expect(state).toMatchObject({ status: "failed", error: "HTTP 503" });
    const unreachable = vi.fn(async () => {
      throw new Error("getaddrinfo ENOTFOUND");
    });
    expect(await runUpdateCheck(on, unreachable as unknown as typeof fetch)).toMatchObject({
      status: "failed",
      error: "getaddrinfo ENOTFOUND",
    });
  });
});
