import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { dataSchema } from "@simitless/core";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { logAction } from "../modules/audit";
import { CREDENTIAL_NAME_RE, encryptSecret, MAX_SECRET_LENGTH } from "../modules/credentials";

const { credentials } = dataSchema;

const rateLimitSchema = z
  .object({
    max: z.number().int().min(1).max(100_000),
    windowSeconds: z.number().int().min(1).max(86_400),
    strategy: z.enum(["spill", "roundrobin"]).optional(),
  })
  .nullable();
const createSchema = z.object({
  name: z.string().regex(CREDENTIAL_NAME_RE, "use UPPER_SNAKE_CASE, e.g. INSEE_KEY"),
  secret: z.string().min(1).max(MAX_SECRET_LENGTH),
  /** Additional keys for the same service (write-only, like the primary). */
  extraSecrets: z.array(z.string().min(1).max(MAX_SECRET_LENGTH)).max(10).optional(),
  rateLimit: rateLimitSchema.optional(),
});
const updateSchema = z.object({
  /** Replaces the primary key when present. */
  secret: z.string().min(1).max(MAX_SECRET_LENGTH).optional(),
  /** Replaces the WHOLE extra-key list when present ([] clears it). */
  extraSecrets: z.array(z.string().min(1).max(MAX_SECRET_LENGTH)).max(10).optional(),
  /** Replaces the rate limit when present (null clears it). */
  rateLimit: rateLimitSchema.optional(),
});

/** The last 4 characters, so the UI can prove which key is stored. */
const hintOf = (secret: string) => secret.slice(-4);
const encryptExtras = (secrets: string[]) =>
  secrets.map((secret) => ({ ciphertext: encryptSecret(secret), hint: hintOf(secret) }));
const extraHintsOf = (extras: unknown) =>
  (Array.isArray(extras) ? extras : [])
    .map((extra) => (extra as { hint?: string }).hint ?? "")
    .filter((hint) => hint !== "");

/**
 * Workspace credentials — write-only API keys for enrichment fields and
 * connectors.
 *
 * The one invariant every route here serves: **the secret goes in and never
 * comes back out.** Reads return name + hint + audit fields; there is no
 * endpoint that returns the secret, and rotation is overwrite-only. Configs
 * reference credentials as `{secret:NAME}`, resolved server-side at fetch
 * time (modules/credentials.ts), so app exports and config history only ever
 * contain the name.
 *
 * Gated on `workspace.edit`: keys are workspace infrastructure, like SMTP.
 */
export default async function credentialRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireCapability("workspace.edit"));

  app.get("/workspaces/:workspaceId/credentials", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select({
        id: credentials.id,
        name: credentials.name,
        hint: credentials.hint,
        extraCiphertexts: credentials.extraCiphertexts,
        rateLimit: credentials.rateLimit,
        createdBy: credentials.createdBy,
        createdAt: credentials.createdAt,
        updatedAt: credentials.updatedAt,
      })
      .from(credentials)
      .where(eq(credentials.workspaceId, workspaceId))
      .orderBy(asc(credentials.name))
      .then((rows) =>
        rows.map(({ extraCiphertexts, ...row }) => ({
          ...row,
          // Hints only — ciphertexts stay server-side like the primary's.
          extraHints: extraHintsOf(extraCiphertexts),
          keyCount: 1 + extraHintsOf(extraCiphertexts).length,
        })),
      );
  });

  app.post(
    "/workspaces/:workspaceId/credentials",
    { schema: { zodBody: createSchema } },
    async (request, reply) => {
      const { workspaceId } = request.params as { workspaceId: string };
      const body = createSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [existing] = await db
        .select({ id: credentials.id })
        .from(credentials)
        .where(and(eq(credentials.workspaceId, workspaceId), eq(credentials.name, body.name)))
        .limit(1);
      if (existing) {
        return reply
          .code(409)
          .send({ error: `a credential named "${body.name}" already exists — rotate it instead` });
      }
      const [row] = await db
        .insert(credentials)
        .values({
          workspaceId,
          name: body.name,
          ciphertext: encryptSecret(body.secret),
          hint: hintOf(body.secret),
          extraCiphertexts: encryptExtras(body.extraSecrets ?? []),
          rateLimit: body.rateLimit ?? null,
          createdBy: currentUserId(request),
        })
        .returning({ id: credentials.id, name: credentials.name, hint: credentials.hint });
      // The audit trail records THAT a key changed, never any part of its value.
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "credential.created",
        detail: { name: body.name },
      });
      return reply.code(201).send(row);
    },
  );

  /** Rotation/settings: overwrite in place, same name, so configs keep working. */
  app.put(
    "/workspaces/:workspaceId/credentials/:credentialId",
    { schema: { zodBody: updateSchema } },
    async (request, reply) => {
      const { workspaceId, credentialId } = request.params as {
        workspaceId: string;
        credentialId: string;
      };
      const body = updateSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const [row] = await db
        .update(credentials)
        .set({
          ...(body.secret !== undefined
            ? { ciphertext: encryptSecret(body.secret), hint: hintOf(body.secret) }
            : {}),
          ...(body.extraSecrets !== undefined
            ? { extraCiphertexts: encryptExtras(body.extraSecrets) }
            : {}),
          ...(body.rateLimit !== undefined ? { rateLimit: body.rateLimit } : {}),
          updatedBy: currentUserId(request),
          updatedAt: new Date(),
        })
        .where(and(eq(credentials.workspaceId, workspaceId), eq(credentials.id, credentialId)))
        .returning({ id: credentials.id, name: credentials.name, hint: credentials.hint });
      if (!row) return reply.code(404).send({ error: "credential not found" });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "credential.rotated",
        detail: { name: row.name },
      });
      return row;
    },
  );

  app.delete("/workspaces/:workspaceId/credentials/:credentialId", async (request, reply) => {
    const { workspaceId, credentialId } = request.params as {
      workspaceId: string;
      credentialId: string;
    };
    const { db } = await dataDbForWorkspace(workspaceId);
    const [row] = await db
      .delete(credentials)
      .where(and(eq(credentials.workspaceId, workspaceId), eq(credentials.id, credentialId)))
      .returning({ name: credentials.name });
    if (!row) return reply.code(404).send({ error: "credential not found" });
    logAction({
      userId: currentUserId(request),
      workspaceId,
      kind: "credential.deleted",
      detail: { name: row.name },
    });
    return reply.code(204).send();
  });
}
