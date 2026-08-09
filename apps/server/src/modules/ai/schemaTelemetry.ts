import { createHmac } from "node:crypto";
import { controlSchema } from "@simitless/core";
import { and, eq, gte } from "drizzle-orm";
import { env } from "../../config";
import { controlDb } from "../../db/control";

const { schemaEvents, workspaces } = controlSchema;

/**
 * M37 phase 0 — the corpus, collected as it happens.
 *
 * The roadmap's sequencing is forced by a data problem wearing an ML costume:
 * no model can be evaluated without a held-out set of *real* apps, and there
 * are no real apps without users. Phase 0 is therefore the only phase
 * buildable now, and it is worth building now precisely because its value
 * compounds — every day it is not collecting is a day of corpus that will
 * never exist.
 *
 * It is also the phase with the sharpest privacy constraints, which is the
 * other reason not to bolt it on later: what a collector records is decided
 * once, and a collector written first and constrained afterwards has already
 * written the rows you did not want.
 *
 * ## Two gates, and both must be open
 *
 * `SCHEMA_TELEMETRY` (deployment, default off) **and**
 * `workspaces.settings.schemaTelemetry` (per workspace, default off). An
 * operator turning collection on does not opt their customers in, and a
 * workspace saying yes on a deployment that collects nothing changes nothing.
 * A self-hoster gets silence by default and has nowhere to send it if they
 * did not: this table is local, and the platform calls home nowhere.
 *
 * ## Schema-level only
 *
 * Every payload passes through `canonical.ts`, which strips ids and keeps
 * config *keys* rather than values — because a default value or a filter can
 * quote a real customer. No record data, no user id, no free text a person
 * typed into their data. What is left is what kinds go together, which is the
 * whole of what the models in M37 need.
 */

export type SchemaOutcome = "shown" | "accepted" | "edited" | "rejected";

export interface SchemaEventInput {
  workspaceId: string;
  feature: string;
  outcome: SchemaOutcome;
  /** Schema-level, already canonical: `{kind, name}` and nothing more. */
  suggestion?: unknown;
  /** What the person ended up with, when they changed it. */
  final?: unknown;
  /** The canonical context the suggestion was made in. */
  context?: unknown;
  /** For a whole generated app: the fingerprint of the structure. */
  structureHash?: string;
}

/**
 * A workspace's key in the corpus: an HMAC of its id, never the id.
 *
 * **Pseudonymous, not anonymous**, and the distinction is worth keeping
 * honest: an operator holding the secret can recompute the key for a given
 * workspace. That is deliberate — a deletion request has to be serviceable,
 * and it cannot be if the link is genuinely one-way. What it does buy is that
 * the table says nothing about who anybody is, and a corpus export carries no
 * workspace identifiers at all.
 *
 * Keyed on `CREDENTIALS_SECRET` because it is the one secret this deployment
 * is already required to set explicitly and keep. Rotating it unlinks the
 * history rather than corrupting it: old rows stay valid as *structure* and
 * stop being attributable — which also means a deletion request cannot reach
 * rows written before a rotation. Say so if anybody asks.
 */
export function corpusKeyOf(workspaceId: string): string {
  const secret = env.CREDENTIALS_SECRET || env.BETTER_AUTH_SECRET;
  return createHmac("sha256", secret).update(`schema-telemetry:${workspaceId}`).digest("hex");
}

/** Whether this workspace has said yes, on a deployment that asked. */
export async function collectsSchemaTelemetry(workspaceId: string): Promise<boolean> {
  if (!env.SCHEMA_TELEMETRY) return false;
  const [row] = await controlDb
    .select({ settings: workspaces.settings })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  return (row?.settings as { schemaTelemetry?: unknown } | null)?.schemaTelemetry === true;
}

/**
 * Record one signal. Never throws, and never blocks the caller.
 *
 * Fire-and-forget for the same reason `logAction` and `markOrphans` are: an
 * assistant that worked must not report failure because the research
 * bookkeeping for it did not land. A lost event costs one row of a corpus
 * that is measured in thousands.
 */
export function recordSchemaEvent(input: SchemaEventInput): void {
  void (async () => {
    if (!(await collectsSchemaTelemetry(input.workspaceId))) return;
    await controlDb.insert(schemaEvents).values({
      corpusKey: corpusKeyOf(input.workspaceId),
      feature: input.feature,
      outcome: input.outcome,
      suggestion: (input.suggestion ?? null) as never,
      final: (input.final ?? null) as never,
      context: (input.context ?? null) as never,
      structureHash: input.structureHash ?? null,
    });
  })().catch((error) => console.error("[telemetry] schema event failed:", error));
}

/**
 * Forget everything a workspace contributed.
 *
 * The other half of "pseudonymous rather than anonymous": the key is
 * recomputable, so a deletion request is answerable. Called on purge, and
 * reachable by an operator on request.
 */
export async function forgetSchemaEvents(workspaceId: string): Promise<number> {
  const gone = await controlDb
    .delete(schemaEvents)
    .where(eq(schemaEvents.corpusKey, corpusKeyOf(workspaceId)))
    .returning({ id: schemaEvents.id })
    .catch((error) => {
      console.error("[telemetry] forgetting failed:", error);
      return [] as { id: string }[];
    });
  return gone.length;
}

/**
 * The corpus since a moment, oldest first — "an export that produces the
 * corpus without a database dump", which is what phase 0 was asked for.
 *
 * Paged by time rather than offset so an export can be resumed from its own
 * last row: a corpus grows while it is being read, and an offset walk over a
 * growing table skips rows.
 */
export async function schemaCorpus(since: Date, limit = 5_000) {
  return controlDb
    .select({
      at: schemaEvents.at,
      feature: schemaEvents.feature,
      outcome: schemaEvents.outcome,
      suggestion: schemaEvents.suggestion,
      final: schemaEvents.final,
      context: schemaEvents.context,
      structureHash: schemaEvents.structureHash,
    })
    .from(schemaEvents)
    .where(gte(schemaEvents.at, since))
    .orderBy(schemaEvents.at)
    .limit(Math.min(Math.max(limit, 1), 50_000));
}

/** How much corpus exists, and over what window — the phase-1 gate. */
export async function schemaCorpusSummary() {
  const rows = await controlDb
    .select({ outcome: schemaEvents.outcome, feature: schemaEvents.feature })
    .from(schemaEvents)
    .where(and(gte(schemaEvents.at, new Date(0))));
  const byOutcome: Record<string, number> = {};
  const byFeature: Record<string, number> = {};
  for (const row of rows) {
    byOutcome[row.outcome] = (byOutcome[row.outcome] ?? 0) + 1;
    byFeature[row.feature] = (byFeature[row.feature] ?? 0) + 1;
  }
  return { events: rows.length, byOutcome, byFeature };
}
