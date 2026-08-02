import type { FastifyInstance } from "fastify";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "./app";
import { isDocumentable, recordedRoutes, toOpenApiPath } from "./modules/openapi";

/**
 * The document is only worth publishing if it describes the API this server
 * really serves. These tests drive the real app and compare the served
 * document against Fastify's own route table, so an endpoint added without a
 * thought for the contract still shows up — and a documented path that no
 * longer exists fails the build.
 */
describe("GET /api/openapi.json", () => {
  let app: FastifyInstance;
  let document: {
    openapi: string;
    info: { title: string; version: string };
    servers: { url: string }[];
    paths: Record<string, Record<string, { tags?: string[] }>>;
  };

  beforeAll(async () => {
    app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/api/openapi.json" });
    expect(response.statusCode).toBe(200);
    document = response.json();
  });

  it("is a valid-looking OpenAPI 3.1 document", () => {
    expect(document.openapi).toBe("3.1.0");
    expect(document.info.title).toContain("Simitless");
    expect(Object.keys(document.paths).length).toBeGreaterThan(80);
  });

  it("documents every route the server serves", () => {
    const documentable = recordedRoutes().filter(isDocumentable);
    const missing = documentable.filter((route) => {
      const path = document.paths[toOpenApiPath(route.url)];
      return !path || !(route.method.toLowerCase() in path);
    });
    expect(
      missing.map((route) => `${route.method} ${route.url}`),
      "routes served but absent from the OpenAPI document",
    ).toEqual([]);
  });

  it("documents no path the server does not serve", () => {
    const served = new Set(
      recordedRoutes()
        .filter(isDocumentable)
        .map((route) => `${route.method.toLowerCase()} ${toOpenApiPath(route.url)}`),
    );
    const phantom: string[] = [];
    for (const [path, methods] of Object.entries(document.paths)) {
      for (const method of Object.keys(methods)) {
        if (!served.has(`${method} ${path}`)) phantom.push(`${method} ${path}`);
      }
    }
    expect(phantom, "documented but not served").toEqual([]);
  });

  it("covers the surfaces an API caller actually needs", () => {
    // Spot-check the endpoints an integration would reach for first, so a
    // refactor that silently drops one is caught here.
    const expected = [
      "get /api/workspaces",
      "post /api/workspaces",
      "get /api/workspaces/{workspaceId}/applications",
      "get /api/workspaces/{workspaceId}/applications/{appId}/types",
      "get /api/workspaces/{workspaceId}/applications/{appId}/entries",
      "post /api/workspaces/{workspaceId}/applications/{appId}/entries",
      "get /api/templates",
      "get /api/search",
    ];
    for (const entry of expected) {
      const [method, path] = entry.split(" ") as [string, string];
      expect(document.paths[path]?.[method], entry).toBeTruthy();
    }
  });

  it("groups endpoints under tags so the document is navigable", () => {
    const tags = new Set<string>();
    for (const methods of Object.values(document.paths))
      for (const operation of Object.values(methods))
        for (const tag of operation.tags ?? []) tags.add(tag);
    expect(tags.has("workspaces")).toBe(true);
    expect(tags.has("applications")).toBe(true);
    expect(tags.size).toBeGreaterThan(5);
  });

  it("is served without authentication — a generator needs it before it has a token", async () => {
    const response = await app.inject({ method: "GET", url: "/api/openapi.json" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
  });
});

describe("GET /api/docs (OpenAPI P3: rendered reference)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  it("serves an HTML page pointing Swagger UI at the document above", async () => {
    const response = await app.inject({ method: "GET", url: "/api/docs" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toContain("/api/openapi.json");
    expect(response.body).toContain("SwaggerUIBundle");
  });

  it("serves its bundled assets locally rather than from a CDN", async () => {
    const bundle = await app.inject({
      method: "GET",
      url: "/api/docs/assets/swagger-ui-bundle.js",
    });
    expect(bundle.statusCode).toBe(200);
    const css = await app.inject({ method: "GET", url: "/api/docs/assets/swagger-ui.css" });
    expect(css.statusCode).toBe(200);
  });
});
