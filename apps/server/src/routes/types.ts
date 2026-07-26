import type { FastifyInstance } from "fastify";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { createTypeSchema, dataSchema, OBJECT_KIND, updateTypeSchema } from "@simitless/core";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { requireAppAccess } from "../auth/appAccess";
import { dataDbForWorkspace } from "../db/routing";
import {
  evaluateFormulaTraced,
  normalizeCalculationConfig,
  readFormulaAst,
  type CalculationConfig,
} from "@simitless/field-calculation";
import { z } from "zod";
import type { DataDb } from "../db/routing";
import {
  needsComputeContext,
  resolveComputeContext,
} from "../modules/entries/computeContext";
import type { FieldRow } from "../modules/entries/validate";
import { registry } from "../plugins";
import { recordConfigHistory } from "../modules/configHistory";
import { bus } from "../realtime";
import { appLockGuard } from "../modules/appLock";

const { types, entries } = dataSchema;

/** A representative value per field kind, for tracing without a real record. */
function dummyValueFor(kind: string): unknown {
  if (["number", "money", "slider", "rating", "duration", "cumulvote", "order"].includes(kind))
    return 1;
  if (["checkbox", "toggle", "checkicon", "boolean"].includes(kind)) return true;
  if (["date", "datetime"].includes(kind)) return "2026-01-01";
  return "sample";
}

async function fieldRowsOf(db: DataDb, workspaceId: string, typeId: string): Promise<FieldRow[]> {
  return db
    .select({ id: types.id, kind: types.kind, name: types.name, config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId))) as Promise<FieldRow[]>;
}

const traceBodySchema = z.object({
  formula: z.string().max(10_000).optional(),
  tree: z.unknown().optional(),
  entryId: z.string().optional(),
});

/** Schema mutation (create/edit/remove tables & fields) is an admin capability. */
const requireSchemaEdit = { preHandler: requireCapability("schema.edit") };

/**
 * Validate a field's configured `defaultValue` against its own kind at
 * save time. Otherwise a wrong-typed default (e.g. "Unknown" on a number
 * field) is stored happily and then makes EVERY create that omits the field
 * fail validation. Returns an error message when the default is invalid, or
 * null when it's absent/valid.
 */
function invalidDefaultValue(kind: string, config: unknown): string | null {
  const cfg = (config ?? {}) as { defaultValue?: unknown };
  if (cfg.defaultValue === undefined || cfg.defaultValue === null) return null;
  const plugin = registry.getFieldType(kind);
  if (!plugin) return null; // object/container nodes have no default semantics
  const raw: unknown = cfg.defaultValue;
  const normalized: unknown = plugin.normalize ? plugin.normalize(raw as never, cfg as never) : raw;
  const result = plugin.validate(normalized as never, cfg as never);
  return result.ok ? null : (result.message ?? "invalid default value");
}

/**
 * Store a calculation field's formula in its canonical form: the JSON tree.
 *
 * A formula authored as text (this editor, an AI suggestion, an import) is
 * parsed here so that it lands in the same shape as one built graphically.
 * Without this, which field holds the formula would depend on which editor
 * wrote it last, and the two would drift.
 *
 * Parsing here also means a syntax error is a 400 at save time instead of an
 * `#ERR:` on every row of the table afterwards.
 */
function normalizedConfig(kind: string, config: unknown): { config: unknown; error?: string } {
  if (config === null || typeof config !== "object") return { config };
  try {
    if (kind === "calculation") {
      return { config: normalizeCalculationConfig(config as CalculationConfig) };
    }
    if (kind === "enrichment") {
      // The enrichment field's inputs are formulas with the same storage rules.
      const cfg = config as {
        input?: CalculationConfig;
        inputs?: Record<string, CalculationConfig>;
      };
      let next = cfg as Record<string, unknown>;
      if (cfg.input && typeof cfg.input === "object") {
        next = { ...next, input: normalizeCalculationConfig(cfg.input) };
      }
      if (cfg.inputs && typeof cfg.inputs === "object") {
        next = {
          ...next,
          inputs: Object.fromEntries(
            Object.entries(cfg.inputs).map(([name, formula]) => [
              name,
              formula && typeof formula === "object" ? normalizeCalculationConfig(formula) : formula,
            ]),
          ),
        };
      }
      return { config: next };
    }
    return { config };
  } catch (error) {
    return { config, error: error instanceof Error ? error.message : String(error) };
  }
}

export default async function typeRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("schema"));

  app.get("/workspaces/:workspaceId/applications/:appId/types", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    return db
      .select()
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)))
      .orderBy(asc(types.sortOrder), asc(types.createdAt));
  });

  app.post("/workspaces/:workspaceId/applications/:appId/types", requireSchemaEdit, async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const body = createTypeSchema.parse(request.body);

    if (body.kind !== OBJECT_KIND && !registry.getFieldType(body.kind)) {
      return reply.code(400).send({
        error: `unknown field kind "${body.kind}"`,
        knownKinds: [OBJECT_KIND, ...registry.listFieldTypes().map((f) => f.kind)],
      });
    }
    const badDefault = invalidDefaultValue(body.kind, body.config);
    if (badDefault) return reply.code(400).send({ error: `default value: ${badDefault}` });
    const normalized = normalizedConfig(body.kind, body.config);
    if (normalized.error) return reply.code(400).send({ error: `formula: ${normalized.error}` });

    const { db } = await dataDbForWorkspace(workspaceId);
    const [type] = await db
      .insert(types)
      .values({
        workspaceId,
        appId,
        parentId: body.parentId ?? null,
        kind: body.kind,
        name: body.name,
        config: normalized.config as typeof body.config,
        sortOrder: body.sortOrder,
        createdBy: currentUserId(request),
      })
      .returning();
    if (!type) throw new Error("insert returned no row");

    bus.publish({ scope: "types", action: "created", workspaceId, appId, id: type.id });
    recordConfigHistory(db, { workspaceId, appId, action: "type.created", changedBy: currentUserId(request) });
    return reply.code(201).send(type);
  });

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    requireSchemaEdit,
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = updateTypeSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      // Validate a changed default value, and canonicalise a changed formula,
      // against the field's OWN kind — which the patch body does not carry.
      const patch: typeof body = { ...body };
      if (body.config !== undefined) {
        const [node] = await db
          .select({ kind: types.kind })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
          .limit(1);
        if (node) {
          const badDefault = invalidDefaultValue(node.kind, body.config);
          if (badDefault) return reply.code(400).send({ error: `default value: ${badDefault}` });
          const normalized = normalizedConfig(node.kind, body.config);
          if (normalized.error) return reply.code(400).send({ error: `formula: ${normalized.error}` });
          patch.config = normalized.config as typeof body.config;
        }
      }
      const [updated] = await db
        .update(types)
        .set({ ...patch, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "type not found" });
      bus.publish({ scope: "types", action: "updated", workspaceId, appId, id: typeId });
      recordConfigHistory(db, { workspaceId, appId, action: "type.updated", changedBy: currentUserId(request) });
      return updated;
    },
  );

  /** Deleting a field keeps entry data (orphaned keys are ignored); deleting a table cascades to child fields. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    requireSchemaEdit,
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const { force } = request.query as { force?: string };
      const { db } = await dataDbForWorkspace(workspaceId);

      const [node] = await db
        .select({ kind: types.kind })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (!node) return reply.code(404).send({ error: "type not found" });

      // Deleting a table that still holds records would leave its entries
      // orphaned (kept, but with no field definitions and unreachable). Refuse
      // unless ?force=true is passed, and then delete the records too so the
      // outcome is explicit rather than silent data rot.
      if (node.kind === OBJECT_KIND) {
        const [{ count } = { count: 0 }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(entries)
          .where(and(eq(entries.workspaceId, workspaceId), eq(entries.typeId, typeId)));
        if (count > 0 && force !== "true") {
          return reply.code(409).send({
            error: `this table still holds ${count} record(s); pass ?force=true to delete them with the table`,
            entries: count,
          });
        }
        if (count > 0) {
          await db
            .delete(entries)
            .where(and(eq(entries.workspaceId, workspaceId), eq(entries.typeId, typeId)));
        }
      }

      const deleted = await db
        .delete(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning({ id: types.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "type not found" });
      bus.publish({ scope: "types", action: "deleted", workspaceId, appId, id: typeId });
      recordConfigHistory(db, { workspaceId, appId, action: "type.deleted", changedBy: currentUserId(request) });
      return reply.code(204).send();
    },
  );

  /**
   * Per-node formula trace — the debugger behind "explain this value".
   *
   * Evaluates the posted formula (tree or text) against either a REAL entry of
   * this table (with the full cross-entry context resolved, so `backlinks()`
   * traces show the actual related rows) or, without an entryId, one row of
   * representative dummy values. Returns the value of every sub-expression,
   * keyed by node path — the same addressing the graphical builder renders.
   *
   * Schema-editor gated: it is an authoring tool, and it reads entry data
   * without the row/field ACL scrubbing of the entries routes, which is
   * acceptable exactly because schema editors are admins.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId/formula-trace",
    requireSchemaEdit,
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = traceBodySchema.parse(request.body);

      const formula =
        body.tree !== undefined && body.tree !== null
          ? readFormulaAst(body.tree)
          : typeof body.formula === "string" && body.formula.trim() !== ""
            ? body.formula
            : null;
      if (formula === null) {
        return reply.code(400).send({ error: "provide a valid formula (tree or text)" });
      }

      const { db } = await dataDbForWorkspace(workspaceId);
      const fields = await fieldRowsOf(db, workspaceId, typeId);

      let data: Record<string, unknown>;
      let entryId: string | null = null;
      let parentId: string | null = null;
      if (body.entryId) {
        const [row] = await db
          .select()
          .from(entries)
          .where(
            and(
              eq(entries.workspaceId, workspaceId),
              eq(entries.appId, appId),
              eq(entries.typeId, typeId),
              eq(entries.id, body.entryId),
            ),
          )
          .limit(1);
        if (!row) return reply.code(404).send({ error: "entry not found in this table" });
        data = row.data as Record<string, unknown>;
        entryId = row.id;
        parentId = row.parentId;
      } else {
        // No entry chosen: latest row if the table has one (a REAL example
        // beats "sample" strings), else dummy values per kind.
        const [latest] = await db
          .select()
          .from(entries)
          .where(
            and(
              eq(entries.workspaceId, workspaceId),
              eq(entries.appId, appId),
              eq(entries.typeId, typeId),
            ),
          )
          .orderBy(desc(entries.updatedAt))
          .limit(1);
        if (latest) {
          data = latest.data as Record<string, unknown>;
          entryId = latest.id;
          parentId = latest.parentId;
        } else {
          data = Object.fromEntries(fields.map((field) => [field.id, dummyValueFor(field.kind)]));
        }
      }

      // The posted formula may use cross-entry functions even if no saved
      // field does yet, so the DRAFT rides along in BOTH calls: the resolver
      // gates its (expensive) backlinks lookup on a field in the list actually
      // using backlinks(), and a list without the draft would skip it — the
      // trace would then show a rollup over an empty list instead of the data.
      const draftField: FieldRow = {
        id: "draft",
        kind: "calculation",
        name: "draft",
        config:
          typeof formula === "string" ? { formula } : { tree: formula },
      };
      const context = needsComputeContext([draftField, ...fields])
        ? await resolveComputeContext(
            db,
            workspaceId,
            [draftField, ...fields],
            data,
            parentId,
            entryId ? { entryId, typeId, appId } : undefined,
          )
        : undefined;

      const { value, steps } = evaluateFormulaTraced(formula, data as never, context);
      return {
        value,
        steps,
        sample: { entryId, dummy: entryId === null },
      };
    },
  );
}
