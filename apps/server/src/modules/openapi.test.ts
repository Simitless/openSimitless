import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ID_PREFIXES } from "@simitless/core";
import {
  buildOpenApiDocument,
  clearRecordedRoutes,
  paramNames,
  recordRoute,
  recordedRoutes,
  tagFor,
  toOpenApiPath,
} from "./openapi";

const options = { version: "test", serverUrl: "https://example.test" };

function withRoutes(register: () => void) {
  clearRecordedRoutes();
  register();
  return buildOpenApiDocument(options) as {
    paths: Record<string, Record<string, Record<string, unknown>>>;
    components: Record<string, unknown>;
    info: Record<string, unknown>;
  };
}

describe("path templating", () => {
  it("converts Fastify params to OpenAPI templates", () => {
    expect(toOpenApiPath("/api/workspaces/:workspaceId/applications/:appId")).toBe(
      "/api/workspaces/{workspaceId}/applications/{appId}",
    );
    expect(paramNames("/api/workspaces/:workspaceId/entries/:entryId")).toEqual([
      "workspaceId",
      "entryId",
    ]);
  });

  it("groups endpoints by surface", () => {
    expect(tagFor("/api/workspaces/:workspaceId")).toBe("workspaces");
    expect(tagFor("/api/workspaces/:workspaceId/applications/:appId/types")).toBe("applications");
    expect(tagFor("/api/portal/:workspaceId/:appId/me")).toBe("portal");
    expect(tagFor("/api/openapi.json")).toBe("meta");
  });
});

describe("recording", () => {
  it("records one entry per real method and ignores HEAD/OPTIONS", () => {
    clearRecordedRoutes();
    recordRoute({ method: ["GET", "HEAD"], url: "/api/things" });
    recordRoute({ method: "POST", url: "/api/things" });
    expect(recordedRoutes().map((route) => route.method)).toEqual(["GET", "POST"]);
  });
});

describe("document", () => {
  it("documents every recorded route, and only real ones", () => {
    const document = withRoutes(() => {
      recordRoute({ method: "GET", url: "/api/workspaces" });
      recordRoute({ method: "POST", url: "/api/workspaces" });
      // Wildcards, hidden routes and non-API surfaces are not part of a contract.
      recordRoute({ method: "GET", url: "/api/auth/*" });
      recordRoute({ method: "GET", url: "/api/internal", schema: { hidden: true } });
      recordRoute({ method: "GET", url: "/robots.txt" });
      recordRoute({ method: "GET", url: "/welcome" });
    });
    expect(Object.keys(document.paths)).toEqual(["/api/workspaces"]);
    expect(Object.keys(document.paths["/api/workspaces"]!).sort()).toEqual(["get", "post"]);
  });

  it("states the typed-id shape of an id path parameter", () => {
    const document = withRoutes(() =>
      recordRoute({ method: "GET", url: "/api/workspaces/:workspaceId/applications/:appId" }),
    );
    const operation = document.paths["/api/workspaces/{workspaceId}/applications/{appId}"]!.get as {
      parameters: { name: string; schema: { pattern?: string }; description?: string }[];
    };
    const workspaceParam = operation.parameters.find((p) => p.name === "workspaceId")!;
    expect(workspaceParam.schema.pattern).toContain(ID_PREFIXES.workspace);
    expect(workspaceParam.description).toContain("workspace id");
    const appParam = operation.parameters.find((p) => p.name === "appId")!;
    expect(appParam.schema.pattern).toContain(ID_PREFIXES.application);
    // The two patterns must differ — that is the whole point of typed ids.
    expect(appParam.schema.pattern).not.toBe(workspaceParam.schema.pattern);
  });

  it("converts a zod body, describing what the caller must SEND", () => {
    const body = z.object({
      name: z.string().min(1).max(200),
      // A defaulted field is optional on input even though it is always
      // present after parsing — `io: "input"` is what gets that right.
      labels: z.array(z.string()).default([]),
    });
    const document = withRoutes(() =>
      recordRoute({ method: "POST", url: "/api/things", schema: { zodBody: body } }),
    );
    const operation = document.paths["/api/things"]!.post as {
      requestBody: { content: { "application/json": { schema: Record<string, unknown> } } };
    };
    const schema = operation.requestBody.content["application/json"].schema;
    expect(schema.type).toBe("object");
    expect(schema.required).toEqual(["name"]);
    expect((schema.properties as Record<string, { maxLength?: number }>).name?.maxLength).toBe(200);
    expect(schema.$schema).toBeUndefined();
  });

  it("flattens a zod query schema into query parameters", () => {
    const document = withRoutes(() =>
      recordRoute({
        method: "GET",
        url: "/api/things",
        schema: { zodQuery: z.object({ typeId: z.string(), limit: z.string().optional() }) },
      }),
    );
    const operation = document.paths["/api/things"]!.get as {
      parameters: { name: string; in: string; required: boolean }[];
    };
    expect(operation.parameters).toEqual([
      { name: "typeId", in: "query", required: true, schema: expect.anything() },
      { name: "limit", in: "query", required: false, schema: expect.anything() },
    ]);
  });

  it("always documents the refusal shape, and both ways to authenticate", () => {
    const document = withRoutes(() => recordRoute({ method: "GET", url: "/api/things" }));
    const operation = document.paths["/api/things"]!.get as {
      responses: Record<string, { content?: { "application/json": { schema: unknown } } }>;
    };
    expect(operation.responses["4XX"]?.content?.["application/json"].schema).toEqual({
      $ref: "#/components/schemas/Error",
    });
    const security = (document.components as { securitySchemes: Record<string, unknown> })
      .securitySchemes;
    expect(Object.keys(security).sort()).toEqual(["apiToken", "sessionCookie"]);
  });

  it("carries summaries and tags through", () => {
    const document = withRoutes(() =>
      recordRoute({
        method: "POST",
        url: "/api/things",
        schema: { summary: "Create a thing", tags: ["things"] },
      }),
    );
    expect(document.paths["/api/things"]!.post).toMatchObject({
      summary: "Create a thing",
      tags: ["things"],
    });
  });
});
