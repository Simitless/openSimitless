import { randomBytes } from "node:crypto";
import { controlSchema } from "@simitless/core";
import { and, count, desc, eq, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  currentUserId,
  hashApiToken,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { logAction } from "../modules/audit";
import { bus } from "../realtime";
import {
  parsePaging,
  parseUserFilter,
  readEmail,
  readPatch,
  readReplace,
  scimError,
  scimList,
  type ScimMember,
  scimUser,
  serviceProviderConfig,
} from "../modules/scim";

const { scimConnections, users, workspaceMembers } = controlSchema;

/**
 * B6 P2 — SCIM 2.0 provisioning, and the admin screen that turns it on.
 *
 * Two route groups with opposite audiences live here on purpose: the SCIM
 * endpoints an IdP calls with a bearer token, and the workspace-settings
 * endpoints an admin calls with a session to mint that token. Keeping them
 * together is what makes the trust boundary readable — one file, and every
 * route in it is either "the directory acting" or "an admin granting the
 * directory the right to act".
 *
 * **What a SCIM token can do is deliberately tiny.** It resolves to one
 * workspace and can only add members, rename them, and remove them. It
 * cannot read a record, touch an app, or reach another workspace. That is
 * why it is not an `api_tokens` row wearing a different hat: a personal
 * token carries a person's whole authority, and handing that to a directory
 * integration would be a far larger grant than the job needs.
 *
 * **Deprovisioning removes the MEMBERSHIP, never the account.** An account
 * can belong to several workspaces and is the author of records, comments
 * and history in each; deleting it because one directory stopped listing
 * somebody would destroy authorship in workspaces that directory has no
 * relationship with. Removing the membership is the complete and correct
 * answer to "this person is no longer with us" as far as one workspace is
 * concerned, and it is what an admin clicking Remove already does.
 */

/** The bearer secret. `scim_` so a leaked string is recognisable in a log. */
const newToken = () => `scim_${randomBytes(24).toString("base64url")}`;

const createSchema = z.object({
  name: z.string().min(1).max(80),
  /** Which workspace role provisioned members land in. */
  defaultRole: z.enum(["viewer", "member", "admin"]).default("member"),
});

export default async function scimRoutes(app: FastifyInstance) {
  // ---- the SCIM endpoints, called by the IdP ------------------------------
  await app.register(async (scim) => {
    /**
     * SCIM speaks `application/scim+json` in BOTH directions, and neither
     * half is optional in practice.
     *
     * Inbound needs its own parser because Fastify's JSON parser is bound to
     * `application/json` alone — without this every create and every patch a
     * real client sends is a 415 before any of this code runs, which is
     * exactly what the first run of the e2e found. The body is JSON; only
     * the label differs.
     *
     * Outbound matters because several clients (Okta's in particular) check
     * the response's type, so it is set once here rather than per route.
     */
    scim.addContentTypeParser(
      "application/scim+json",
      { parseAs: "string" },
      (_request, body, done) => {
        try {
          done(null, body === "" ? undefined : JSON.parse(body as string));
        } catch (error) {
          done(error as Error, undefined);
        }
      },
    );
    scim.addHook("onSend", async (_request, reply, payload) => {
      if (reply.statusCode !== 204) reply.header("Content-Type", "application/scim+json");
      return payload;
    });

    /**
     * The token is the whole authentication. There is no session, no cookie
     * and no user behind a SCIM request — the directory is the caller.
     */
    scim.addHook("preHandler", async (request, reply) => {
      const header = request.headers.authorization;
      if (!header?.startsWith("Bearer scim_")) {
        // WWW-Authenticate is not decoration: a client that gets a bare 401
        // often retries forever, and one that is told the scheme stops.
        reply.header("WWW-Authenticate", "Bearer");
        return reply.code(401).send(scimError(401, "a SCIM bearer token is required"));
      }
      const token = header.slice("Bearer ".length);
      const [connection] = await controlDb
        .select({
          id: scimConnections.id,
          workspaceId: scimConnections.workspaceId,
          defaultRole: scimConnections.defaultRole,
        })
        .from(scimConnections)
        .where(eq(scimConnections.tokenHash, hashApiToken(token)))
        .limit(1);
      if (!connection) {
        reply.header("WWW-Authenticate", "Bearer");
        return reply.code(401).send(scimError(401, "unknown SCIM token"));
      }
      request.scim = connection;
      // Fire-and-forget: an admin looking at the settings screen wants to
      // know the directory is still talking to us, and a failed write here
      // must never fail the sync.
      void controlDb
        .update(scimConnections)
        .set({ lastUsedAt: new Date() })
        .where(eq(scimConnections.id, connection.id))
        .catch(() => {});
    });

    const base = "/scim/v2";
    const locationBase = (request: FastifyRequest) => {
      const proto =
        (request.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim() ??
        request.protocol;
      return `${proto}://${request.headers.host ?? "localhost"}/api${base}`;
    };

    /** Discovery. Clients fetch these before they will sync anything. */
    scim.get(`${base}/ServiceProviderConfig`, async (request) =>
      serviceProviderConfig(`${locationBase(request)}/docs`),
    );
    // One resource type, User. Groups are absent rather than empty: see the
    // module comment for why an endpoint that accepted group pushes and did
    // nothing would be worse than not offering one.
    scim.get(`${base}/ResourceTypes`, async (request) => ({
      schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
      totalResults: 1,
      startIndex: 1,
      itemsPerPage: 1,
      Resources: [
        {
          schemas: ["urn:ietf:params:scim:schemas:core:2.0:ResourceType"],
          id: "User",
          name: "User",
          endpoint: "/Users",
          schema: "urn:ietf:params:scim:schemas:core:2.0:User",
          meta: {
            resourceType: "ResourceType",
            location: `${locationBase(request)}/ResourceTypes/User`,
          },
        },
      ],
    }));

    /** Everyone this workspace's directory can see: its members. */
    async function membersOf(workspaceId: string, email?: string): Promise<ScimMember[]> {
      const rows = await controlDb
        .select({
          userId: users.id,
          email: users.email,
          name: users.name,
          createdAt: workspaceMembers.createdAt,
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(
          email
            ? and(
                eq(workspaceMembers.workspaceId, workspaceId),
                sql`lower(${users.email}) = ${email.toLowerCase()}`,
              )
            : eq(workspaceMembers.workspaceId, workspaceId),
        )
        .orderBy(desc(workspaceMembers.createdAt));
      // Anyone still a member is active by definition — deprovisioning is
      // membership removal, so there is no inactive-but-present state to
      // report. A client that asks for a removed user gets a 404, which is
      // the same thing said the other way round.
      return rows.map((row) => ({ ...row, active: true }));
    }

    scim.get(`${base}/Users`, async (request, reply) => {
      const { workspaceId } = request.scim;
      const query = request.query as { filter?: string; startIndex?: string; count?: string };
      const filter = parseUserFilter(query.filter);
      if (filter.kind === "unsupported")
        return reply
          .code(400)
          .send(scimError(400, `unsupported filter: ${query.filter}`, "invalidFilter"));
      const { startIndex, count: pageSize } = parsePaging(query);
      const all = await membersOf(
        workspaceId,
        filter.kind === "userName" ? filter.value : undefined,
      );
      const page = all.slice(startIndex - 1, startIndex - 1 + pageSize);
      return scimList(
        page.map((member) => scimUser(member, locationBase(request))),
        { startIndex, total: all.length },
      );
    });

    scim.get(`${base}/Users/:id`, async (request, reply) => {
      const { id } = request.params as { id: string };
      const [member] = (await membersOf(request.scim.workspaceId)).filter(
        (candidate) => candidate.userId === id,
      );
      if (!member) return reply.code(404).send(scimError(404, "no such user in this workspace"));
      return scimUser(member, locationBase(request));
    });

    /**
     * Provision. The account may already exist — somebody who signed up
     * here before the directory was connected, or who is already a member of
     * another workspace — so this attaches rather than creating a second
     * account for the same address. That is the same rule B6 P1 established
     * for SSO account linking, and breaking it here would give one human two
     * accounts depending on which door they came through.
     */
    scim.post(`${base}/Users`, async (request, reply) => {
      const { workspaceId, defaultRole } = request.scim;
      const email = readEmail(request.body);
      if (!email)
        return reply
          .code(400)
          .send(scimError(400, "userName or a primary email is required", "invalidValue"));
      const name = readReplace(request.body).name ?? "";

      const existingMember = (await membersOf(workspaceId, email))[0];
      if (existingMember)
        // 409 with `uniqueness` is what a client expects, and several treat
        // anything else as a hard sync failure rather than "already there".
        return reply.code(409).send(scimError(409, "already a member", "uniqueness"));

      const [existingUser] = await controlDb
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);

      let userId = existingUser?.id;
      if (!userId) {
        // A provisioned account has no password: the directory is how they
        // sign in. `emailVerified` is true because the directory is the
        // authority on its own addresses — the same trust B6 P1 places in it
        // for linking, and without it the account cannot be used.
        const [created] = await controlDb
          .insert(users)
          .values({ email, name, emailVerified: true })
          .returning({ id: users.id });
        if (!created) return reply.code(500).send(scimError(500, "could not create the account"));
        userId = created.id;
      } else if (name && !existingUser?.name) {
        await controlDb.update(users).set({ name }).where(eq(users.id, userId));
      }

      await controlDb
        .insert(workspaceMembers)
        .values({ workspaceId, userId, role: defaultRole })
        .onConflictDoNothing();
      logAction({
        userId: null,
        workspaceId,
        kind: "scim.provisioned",
        detail: { email, role: defaultRole, connectionId: request.scim.id },
      });
      bus.publish({ scope: "workspaces", action: "updated", workspaceId });

      const member = (await membersOf(workspaceId, email))[0];
      if (!member) return reply.code(500).send(scimError(500, "could not read back the member"));
      reply.header("Location", `${locationBase(request)}/Users/${member.userId}`);
      return reply.code(201).send(scimUser(member, locationBase(request)));
    });

    /** PUT replaces, PATCH amends; both reduce to the same two attributes. */
    for (const method of ["put", "patch"] as const) {
      scim[method](`${base}/Users/:id`, async (request, reply) => {
        const { workspaceId } = request.scim;
        const { id } = request.params as { id: string };
        const member = (await membersOf(workspaceId)).find((candidate) => candidate.userId === id);
        if (!member) return reply.code(404).send(scimError(404, "no such user in this workspace"));
        const changes = method === "put" ? readReplace(request.body) : readPatch(request.body);

        if (changes.name && changes.name !== member.name)
          await controlDb.update(users).set({ name: changes.name }).where(eq(users.id, id));

        if (changes.active === false) {
          await deprovision(workspaceId, id, request.scim.id);
          // The resource still exists as far as SCIM is concerned; it is
          // simply inactive now. Reporting it as gone here would make a
          // client that re-reads think its own PATCH had failed.
          return { ...scimUser({ ...member, active: false }, locationBase(request)) };
        }
        return scimUser({ ...member, name: changes.name ?? member.name }, locationBase(request));
      });
    }

    scim.delete(`${base}/Users/:id`, async (request, reply) => {
      const { workspaceId } = request.scim;
      const { id } = request.params as { id: string };
      const member = (await membersOf(workspaceId)).find((candidate) => candidate.userId === id);
      if (!member) return reply.code(404).send(scimError(404, "no such user in this workspace"));
      await deprovision(workspaceId, id, request.scim.id);
      return reply.code(204).send();
    });

    /**
     * Remove the membership and nothing else. The last owner is refused, for
     * the same reason the members screen refuses it: a workspace with no
     * owner cannot be administered by anybody, and a directory
     * misconfiguration should not be able to strand one.
     */
    async function deprovision(workspaceId: string, userId: string, connectionId: string) {
      const [membership] = await controlDb
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
        )
        .limit(1);
      if (membership?.role === "owner") {
        const [{ owners } = { owners: 0 }] = await controlDb
          .select({ owners: count() })
          .from(workspaceMembers)
          .where(
            and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.role, "owner")),
          );
        if (owners <= 1) return;
      }
      await controlDb
        .delete(workspaceMembers)
        .where(
          and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
        );
      logAction({
        userId: null,
        workspaceId,
        kind: "scim.deprovisioned",
        detail: { userId, connectionId },
      });
      bus.publish({ scope: "workspaces", action: "updated", workspaceId });
    }
  });

  // ---- the admin endpoints, called from workspace settings ----------------
  await app.register(async (admin) => {
    admin.addHook("preHandler", requireUser);
    admin.addHook("preHandler", requireWorkspaceMember);
    const base = "/workspaces/:workspaceId/scim";

    admin.get(base, { preHandler: requireCapability("workspace.edit") }, async (request) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const rows = await controlDb
        .select({
          id: scimConnections.id,
          name: scimConnections.name,
          defaultRole: scimConnections.defaultRole,
          createdAt: scimConnections.createdAt,
          lastUsedAt: scimConnections.lastUsedAt,
        })
        .from(scimConnections)
        .where(eq(scimConnections.workspaceId, workspaceId))
        .orderBy(desc(scimConnections.createdAt));
      return {
        connections: rows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
          lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
        })),
      };
    });

    admin.post(
      base,
      { preHandler: requireCapability("workspace.edit"), schema: { zodBody: createSchema } },
      async (request, reply) => {
        const { workspaceId } = request.params as { workspaceId: string };
        const body = createSchema.parse(request.body);
        const token = newToken();
        const [row] = await controlDb
          .insert(scimConnections)
          .values({
            workspaceId,
            name: body.name,
            tokenHash: hashApiToken(token),
            defaultRole: body.defaultRole,
            createdBy: currentUserId(request),
          })
          .returning({ id: scimConnections.id, name: scimConnections.name });
        if (!row) return reply.code(500).send({ error: "could not create the connection" });
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "scim.connectionCreated",
          detail: { name: row.name, defaultRole: body.defaultRole },
        });
        // The only time the plaintext exists outside the IdP's configuration.
        return reply.code(201).send({ id: row.id, name: row.name, token });
      },
    );

    admin.delete(
      `${base}/:connectionId`,
      { preHandler: requireCapability("workspace.edit") },
      async (request, reply) => {
        const { workspaceId, connectionId } = request.params as {
          workspaceId: string;
          connectionId: string;
        };
        const [removed] = await controlDb
          .delete(scimConnections)
          .where(
            and(eq(scimConnections.workspaceId, workspaceId), eq(scimConnections.id, connectionId)),
          )
          .returning({ name: scimConnections.name });
        if (!removed) return reply.code(404).send({ error: "connection not found" });
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "scim.connectionRevoked",
          detail: { name: removed.name },
        });
        return reply.code(204).send();
      },
    );
  });
}

declare module "fastify" {
  interface FastifyRequest {
    /** Set by the SCIM preHandler: which workspace this token speaks for. */
    scim: { id: string; workspaceId: string; defaultRole: string };
  }
}
