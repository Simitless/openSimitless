import { and, desc, eq } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { DataDb } from "../db/routing";
import { buildAppDefinition } from "./appDefinition";
import { canonicalDigest, configChainHashOf } from "./certify";

const { configHistory } = dataSchema;

/**
 * Snapshot an app's configuration after a config write.
 *
 * Mirrors `recordEntryHistory`: fire-and-forget, never throws, hash-chained so
 * a deleted or rewritten version breaks the chain. Two differences that matter:
 *
 *  - it snapshots AFTER the write (the definition as it now stands), where
 *    entry history snapshots the value BEFORE it — config history answers "what
 *    did this app look like at time T", so each row is a restorable state;
 *  - it is de-duplicated by digest: a PATCH that changes nothing (or only
 *    touches something outside the definition) records no version, so the trail
 *    stays a list of real changes rather than a list of requests.
 */
export function recordConfigHistory(
  db: DataDb,
  input: {
    workspaceId: string;
    appId: string;
    /** What triggered it, e.g. "type.created", "workflow.updated". */
    action: string;
    changedBy: string | null;
  },
): void {
  void (async () => {
    const built = await buildAppDefinition(db, input.workspaceId, input.appId);
    if (!built) return; // app deleted in the meantime
    const digest = canonicalDigest(built.definition);

    const [previous] = await db
      .select({ digest: configHistory.digest, chainHash: configHistory.chainHash })
      .from(configHistory)
      .where(
        and(
          eq(configHistory.workspaceId, input.workspaceId),
          eq(configHistory.appId, input.appId),
        ),
      )
      .orderBy(desc(configHistory.changedAt))
      .limit(1);

    // Nothing actually changed — don't record a version.
    if (previous?.digest === digest) return;

    const row = {
      workspaceId: input.workspaceId,
      appId: input.appId,
      action: input.action,
      digest,
      definition: built.definition as unknown as Record<string, unknown>,
      changedBy: input.changedBy,
    };
    await db
      .insert(configHistory)
      .values({
        ...row,
        chainHash: configChainHashOf(previous?.chainHash ?? null, {
          appId: input.appId,
          action: input.action,
          digest,
        }),
      });
  })().catch((error) => console.error("[audit] config history failed:", error));
}

/** Head hash + row count for an app's config chain (audit bundle). */
export async function configChainSummary(
  db: DataDb,
  workspaceId: string,
  appId: string,
): Promise<{ head: string | null; versions: number }> {
  const rows = await db
    .select({ chainHash: configHistory.chainHash })
    .from(configHistory)
    .where(and(eq(configHistory.workspaceId, workspaceId), eq(configHistory.appId, appId)))
    .orderBy(desc(configHistory.changedAt));
  return { head: rows[0]?.chainHash ?? null, versions: rows.length };
}
