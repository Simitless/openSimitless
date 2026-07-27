import { desc, eq } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import type { DataDb } from "../db/routing";
import { chainHashOf } from "./certify";

const { entriesHistory } = dataSchema;
const { userActions } = controlSchema;

/**
 * Record an entry-data snapshot (legacy *_history). Never throws.
 * M41: every row is hash-chained per workspace (chain_hash =
 * sha256(previous || row)) so an auditor can prove the history was not
 * rewritten. Chained best-effort: concurrent writes may fork a link,
 * which shows up as two rows sharing a parent — still tamper-evident.
 */
export function recordEntryHistory(
  db: DataDb,
  input: {
    workspaceId: string;
    entryId: string;
    typeId: string;
    action: "created" | "updated" | "deleted" | "restored";
    data: Record<string, unknown>;
    changedBy: string | null;
  },
): void {
  void (async () => {
    const [previous] = await db
      .select({ chainHash: entriesHistory.chainHash })
      .from(entriesHistory)
      .where(eq(entriesHistory.workspaceId, input.workspaceId))
      .orderBy(desc(entriesHistory.changedAt))
      .limit(1);
    await db
      .insert(entriesHistory)
      .values({ ...input, chainHash: chainHashOf(previous?.chainHash ?? null, input) });
  })().catch((error) => console.error("[audit] entry history failed:", error));
}

/** Record a user action in the control-plane activity log. Never throws. */
export function logAction(input: {
  userId: string | null;
  workspaceId: string | null;
  kind: string;
  detail?: Record<string, unknown>;
}): void {
  void controlDb
    .insert(userActions)
    .values({ ...input, detail: input.detail ?? {} })
    .catch((error) => console.error("[audit] action log failed:", error));
}
