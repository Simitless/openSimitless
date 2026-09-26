import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  __chatCompleteForTests as chatComplete,
  aiBaseUrlProblem,
  type AiConfig,
  isTenantEndpoint,
  providerStatusHint,
} from "./ai";

/**
 * P-S4 — a workspace's AI `baseUrl` is typed by any workspace admin, so it is
 * an SSRF vector on a shared host: it must pass the public-address guard, at
 * save time and again at connect time, and what the far end says must not be
 * echoed back. The operator's own endpoints are trusted and must keep working
 * on a private address (a local Ollama is the documented sovereign setup).
 */

const tenant = (baseUrl: string): AiConfig => ({
  provider: "openai-compatible",
  model: "m",
  baseUrl,
  apiKey: "",
});

describe("isTenantEndpoint", () => {
  it("treats the workspace's own config, and a hand-built one, as a tenant's", () => {
    expect(isTenantEndpoint(tenant(""))).toBe(true);
    expect(isTenantEndpoint({ ...tenant(""), source: "workspace" })).toBe(true);
  });
  it("trusts the operator's platform and free-tier providers", () => {
    expect(isTenantEndpoint({ ...tenant(""), source: "platform" })).toBe(false);
    expect(isTenantEndpoint({ ...tenant(""), source: "platform-free" })).toBe(false);
  });
});

describe("aiBaseUrlProblem (the save-time check)", () => {
  it("accepts a blank URL — the provider's default", async () => {
    expect(await aiBaseUrlProblem("", false)).toBeNull();
  });

  it("refuses private, loopback and metadata destinations", async () => {
    for (const url of [
      "http://169.254.169.254/latest/meta-data",
      "http://localhost:11434/v1",
      "http://127.0.0.1:5433/",
      "http://10.0.0.5/v1",
      "http://[::1]:11434/v1",
      "http://[::ffff:169.254.169.254]/v1",
      "http://metadata.google.internal/v1",
      "http://198.18.0.1/v1",
    ]) {
      expect(await aiBaseUrlProblem(url, false), url).toMatch(/not allowed/);
    }
  });

  it("refuses what is not an http(s) URL", async () => {
    expect(await aiBaseUrlProblem("file:///etc/passwd", false)).toMatch(/http/);
    expect(await aiBaseUrlProblem("not a url", false)).toMatch(/http/);
  });

  it("lets through a name that merely does not resolve now — the call re-checks", async () => {
    expect(await aiBaseUrlProblem("http://ai.invalid/v1", false)).toBeNull();
  });

  it("lets an operator who opted in point a workspace at a private model", async () => {
    expect(await aiBaseUrlProblem("http://localhost:11434/v1", true)).toBeNull();
    // …but it is still a URL check, not no check.
    expect(await aiBaseUrlProblem("file:///etc/passwd", true)).toMatch(/http/);
  });
});

describe("providerStatusHint", () => {
  it("says what a status most likely means, in our words", () => {
    expect(providerStatusHint(401)).toMatch(/API key/);
    expect(providerStatusHint(404)).toMatch(/base URL/);
    expect(providerStatusHint(429)).toMatch(/rate/);
    expect(providerStatusHint(503)).toMatch(/failing/);
  });
});

describe("chatComplete against a local endpoint", () => {
  let server: Server;
  let base = "";
  let hits = 0;
  let mode: "fail" | "ok" = "fail";

  beforeAll(async () => {
    server = createServer((_request, response) => {
      hits += 1;
      if (mode === "fail") {
        response.writeHead(500, { "content-type": "text/plain" });
        response.end("SSH-2.0-OpenSSH_9.6 internal-banner-that-must-not-leak");
        return;
      }
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { content: "hi" } }] }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it("refuses a tenant's loopback base URL without sending anything", async () => {
    hits = 0;
    const error = (await chatComplete(tenant(base), { system: "s", user: "u" }).catch(
      (caught: unknown) => caught,
    )) as Error & { statusCode?: number };
    expect(error.statusCode).toBe(502);
    expect(error.message).toMatch(
      /could not reach the openai-compatible provider at .*not allowed/,
    );
    expect(hits, "the guard must refuse before connecting").toBe(0);
  });

  it("reaches the operator's private endpoint, and does not echo what it said", async () => {
    mode = "fail";
    const error = (await chatComplete({ ...tenant(base), source: "platform" } as AiConfig, {
      system: "s",
      user: "u",
    }).catch((caught: unknown) => caught)) as Error & { statusCode?: number };
    expect(error.statusCode).toBe(502);
    expect(error.message).toBe("AI provider error (500): the provider is failing");
    expect(error.message).not.toContain("banner");
  });

  it("still works end to end for the operator's endpoint", async () => {
    mode = "ok";
    const result = await chatComplete({ ...tenant(base), source: "platform-free" } as AiConfig, {
      system: "s",
      user: "u",
    });
    expect(result.text).toBe("hi");
  });
});
