import { describe, expect, it } from "vitest";
import { workspaceOfRequest } from "./app";

/**
 * Who a response's bytes are billed to.
 *
 * The rule is deliberately narrow — a route parameter, or the first segment of
 * a `/files/` path — because the failure mode of a loose one is not a missing
 * number, it is bytes attributed to the wrong workspace. On a hosted
 * deployment that is somebody else's invoice, which is worse than no invoice
 * line at all.
 */
describe("which workspace a response is attributed to", () => {
  it("takes the route parameter when there is one", () => {
    expect(workspaceOfRequest({ params: { workspaceId: "ws_1" }, url: "/api/anything" })).toBe(
      "ws_1",
    );
  });

  it("takes the first segment of a local file path", () => {
    // The local driver serves `/files/<workspaceId>/…` through @fastify/static,
    // which has no route parameters at all — so without this the driver whose
    // bytes we *can* measure exactly would be the one measuring nothing.
    expect(workspaceOfRequest({ url: "/files/ws_1/app_1/typ_1/photo-1a2b3c4d.png" })).toBe("ws_1");
    expect(workspaceOfRequest({ url: "/files/ws_1/logo.png?exp=1&sig=abc" })).toBe("ws_1");
  });

  it("prefers the parameter over the path", () => {
    // The S3 read route is `/api/workspaces/:workspaceId/files/*`, which
    // matches neither pattern by accident and the parameter by design.
    expect(workspaceOfRequest({ params: { workspaceId: "ws_2" }, url: "/files/ws_1/a.png" })).toBe(
      "ws_2",
    );
  });

  it("attributes nothing rather than something wrong", () => {
    // Sign-in, health, the public template catalogue: real bytes, no workspace
    // to bill them to. Counting them against whichever workspace was handy
    // would be worse than not counting them.
    expect(workspaceOfRequest({ url: "/api/health" })).toBeNull();
    expect(workspaceOfRequest({ url: "/api/auth/sign-in/email" })).toBeNull();
    expect(workspaceOfRequest({})).toBeNull();
    expect(workspaceOfRequest({ params: {}, url: "/files/" })).toBeNull();
    expect(workspaceOfRequest({ params: { workspaceId: 42 }, url: "/api/x" })).toBeNull();
  });

  it("decodes a percent-escaped segment, and survives a broken one", () => {
    expect(workspaceOfRequest({ url: "/files/ws%5F1/a.png" })).toBe("ws_1");
    // A malformed escape must not throw inside a response hook.
    expect(workspaceOfRequest({ url: "/files/%E0%A4%A/a.png" })).toBeNull();
  });
});
