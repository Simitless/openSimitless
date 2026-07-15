import { controlSchema, dataSchema } from "@simitless/core";
import { controlDb } from "../db/control";
import type { DataDb } from "../db/routing";

const { entriesHistory } = dataSchema;
const { userActions } = controlSchema;

/** Record an entry-data snapshot (legacy *_history). Never throws. */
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
  void db
    .insert(entriesHistory)
    .values(input)
    .catch((error) => console.error("[audit] entry history failed:", error));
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
