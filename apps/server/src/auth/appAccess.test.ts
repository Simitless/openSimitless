import { dataSchema } from "@simitless/core";
import type { FastifyReply, FastifyRequest } from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A stand-in data plane: each workspace holds the apps and tables listed here,
 * and a query answers from the workspace it was opened on. That is exactly the
 * property the cache-poisoning bug ignored — the same app id asked about in
 * two workspaces has two different answers.
 */
const workspaces: Record<
  string,
  { apps: { restrictedTo: unknown }[]; types: { id: string; appId: string }[] }
> = {};

vi.mock("../db/routing", () => ({
  dataDbForWorkspace: async (workspaceId: string) => {
    const data = workspaces[workspaceId] ?? { apps: [], types: [] };
    const db = {
      select: () => ({
        from: (table: unknown) => ({
          where: () => {
            const rows = table === dataSchema.applications ? data.apps : data.types;
            return Object.assign(Promise.resolve(rows), { limit: async () => rows });
          },
        }),
      }),
    };
    return { db };
  },
}));

const {
  appAccessDecision,
  appCacheKey,
  invalidateAppAccessCache,
  requireAppAccess,
  typeIdsNamedBy,
} = await import("./appAccess");

function call(input: {
  workspaceId: string;
  appId: string;
  userId: string;
  role?: string;
  query?: unknown;
  body?: unknown;
}) {
  const reply = {
    statusCode: 200,
    code(status: number) {
      this.statusCode = status;
      return this;
    },
    send() {
      return this;
    },
  };
  const request = {
    params: { workspaceId: input.workspaceId, appId: input.appId },
    query: input.query ?? {},
    body: input.body,
    userId: input.userId,
    memberRole: input.role ?? "member",
  } as unknown as FastifyRequest;
  return requireAppAccess(request, reply as unknown as FastifyReply).then(() => reply.statusCode);
}

describe("appAccessDecision", () => {
  const member = { userId: "usr_1", isAdmin: false };
  const admin = { userId: "usr_9", isAdmin: true };

  it("is a 404 for an app that is not in the workspace — for admins too", () => {
    expect(appAccessDecision(null, member)).toBe("not-found");
    expect(appAccessDecision(null, admin)).toBe("not-found");
  });

  it("lets anybody into an unrestricted app", () => {
    expect(appAccessDecision({ restrictedTo: null }, member)).toBe("allow");
  });

  it("narrows a restricted app to its list, admins aside", () => {
    expect(appAccessDecision({ restrictedTo: ["usr_2"] }, member)).toBe("restricted");
    expect(appAccessDecision({ restrictedTo: ["usr_1"] }, member)).toBe("allow");
    expect(appAccessDecision({ restrictedTo: [] }, admin)).toBe("allow");
  });
});

describe("typeIdsNamedBy", () => {
  it("collects the table from the path, the query and the body", () => {
    expect(
      typeIdsNamedBy({
        params: { typeId: "typ_a" },
        query: { typeId: "typ_b" },
        body: { typeId: "typ_c" },
      }).sort(),
    ).toEqual(["typ_a", "typ_b", "typ_c"]);
  });

  it("ignores anything that is not a non-empty string, and arrays", () => {
    expect(typeIdsNamedBy({ query: { typeId: "" }, body: [{ typeId: "typ_x" }] })).toEqual([]);
    expect(typeIdsNamedBy({ query: { typeId: ["typ_x"] }, body: "typ_x" })).toEqual([]);
    expect(typeIdsNamedBy({})).toEqual([]);
  });
});

describe("requireAppAccess", () => {
  beforeEach(() => {
    invalidateAppAccessCache();
    for (const key of Object.keys(workspaces)) delete workspaces[key];
    workspaces.ws_a = { apps: [], types: [] };
    workspaces.ws_b = {
      apps: [{ restrictedTo: ["usr_insider"] }],
      types: [
        { id: "typ_restricted", appId: "app_b" },
        { id: "typ_open", appId: "app_open" },
      ],
    };
  });

  it("keys its cache by workspace, so a foreign lookup cannot open an app", async () => {
    // Workspace A names B's app: nothing there, and — the bug — that answer
    // used to be cached against the bare app id as "unrestricted".
    expect(await call({ workspaceId: "ws_a", appId: "app_b", userId: "usr_a" })).toBe(404);
    expect(await call({ workspaceId: "ws_b", appId: "app_b", userId: "usr_outsider" })).toBe(403);
    expect(await call({ workspaceId: "ws_b", appId: "app_b", userId: "usr_insider" })).toBe(200);
  });

  it("does not let an admin rank in one workspace vouch for another's app", async () => {
    expect(
      await call({ workspaceId: "ws_a", appId: "app_b", userId: "usr_a", role: "owner" }),
    ).toBe(404);
  });

  it("refuses a table from another app, wherever the request names it", async () => {
    workspaces.ws_b = {
      apps: [{ restrictedTo: null }],
      types: workspaces.ws_b?.types ?? [],
    };
    const base = { workspaceId: "ws_b", appId: "app_open", userId: "usr_1" };
    expect(await call({ ...base, query: { typeId: "typ_open" } })).toBe(200);
    expect(await call({ ...base, query: { typeId: "typ_restricted" } })).toBe(404);
    expect(await call({ ...base, body: { typeId: "typ_restricted" } })).toBe(404);
    expect(await call({ ...base, query: { typeId: "typ_nowhere" } })).toBe(404);
  });

  it("invalidates one app in one workspace", async () => {
    expect(appCacheKey("ws_a", "app_1")).not.toBe(appCacheKey("ws_b", "app_1"));
    const insider = { workspaceId: "ws_b", appId: "app_b", userId: "usr_insider" };
    expect(await call(insider)).toBe(200);
    workspaces.ws_b = { apps: [{ restrictedTo: [] }], types: [] };
    expect(await call(insider)).toBe(200); // still cached
    invalidateAppAccessCache("ws_a", "app_b"); // the wrong workspace changes nothing
    expect(await call(insider)).toBe(200);
    invalidateAppAccessCache("ws_b", "app_b");
    expect(await call(insider)).toBe(403);
  });
});
