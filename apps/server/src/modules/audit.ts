import {
  controlSchema,
  dataSchema,
  OBJECT_KIND,
  PAGE_KIND,
  type StoredData,
} from "@simitless/core";
import { desc, eq } from "drizzle-orm";
import { controlDb } from "../db/control";
import type { DataDb } from "../db/routing";
import { chainHashOf } from "./certify";
import { viaDomain } from "./requestContext";

const { entriesHistory } = dataSchema;
const { userActions } = controlSchema;

/** What a history row says, whoever wrote it. */
interface EntryHistoryInput {
  workspaceId: string;
  entryId: string;
  typeId: string;
  action: "created" | "updated" | "deleted" | "restored";
  /**
   * The record's values in their STORED form (keyed by storage key), not
   * translated. History is an internal audit trail always read back with the
   * type in hand, and a bulk delete spans several types at once — translating
   * here would mean a field lookup per row on exactly the path that least
   * wants one. The rollback route translates when it reads.
   */
  data: StoredData;
}

/**
 * Record an entry-data snapshot (legacy *_history). Never throws.
 * M41: every row is hash-chained per workspace (chain_hash =
 * sha256(previous || row)) so an auditor can prove the history was not
 * rewritten. Chained best-effort: concurrent writes may fork a link,
 * which shows up as two rows sharing a parent — still tamper-evident.
 */
export function recordEntryHistory(
  db: DataDb,
  input: EntryHistoryInput & { changedBy: string | null },
): void {
  // B142 — read now, in the request's own turn: by the time the write below
  // runs the request may be over.
  writeEntryHistory(db, input, viaDomain());
}

/**
 * A change no session made, in the same trail as everybody else's: an
 * automation (B153), a connector's sync, an inbound webhook, a public form
 * (B154).
 *
 * `by` is who made it. For an automation or a connector it is their own id:
 * ids are typed (docs/IDS.md), so `wfl_…` or `con_…` in `changed_by` says
 * what it is without a column to say so. A webhook and a form have no row
 * of their own (they live in their table's config), so they are named by
 * a fixed tag from `HISTORY_SOURCES` (historyAuthor.ts). The history route
 * names all of them.
 *
 * Through no custom domain, always. None of them acts for a session: a
 * scheduled run or a sync has none, a delivery and a form are nobody's, and
 * a run that a member's edit set off is the workspace's rule acting, not
 * that member. Their own edit is the row just before, and it carries their
 * domain.
 */
export function recordUnattendedHistory(
  db: DataDb,
  input: EntryHistoryInput & { by: string },
): void {
  const { by, ...row } = input;
  writeEntryHistory(db, { ...row, changedBy: by }, null);
}

function writeEntryHistory(
  db: DataDb,
  input: EntryHistoryInput & { changedBy: string | null },
  via: string | null,
): void {
  void (async () => {
    const [previous] = await db
      .select({ chainHash: entriesHistory.chainHash })
      .from(entriesHistory)
      .where(eq(entriesHistory.workspaceId, input.workspaceId))
      .orderBy(desc(entriesHistory.changedAt))
      .limit(1);
    await db.insert(entriesHistory).values({
      ...input,
      viaDomain: via,
      chainHash: chainHashOf(previous?.chainHash ?? null, input),
    });
  })().catch((error) => console.error("[audit] entry history failed:", error));
}

/**
 * Record a user action in the control-plane activity log. Never throws.
 *
 * B142 — the entry says which custom domain the acting session was made on,
 * if any. Nobody passes it: it is the request's own (`requestContext.ts`),
 * so that an action logged from a route written tomorrow carries it too.
 */
export function logAction(input: {
  userId: string | null;
  workspaceId: string | null;
  kind: string;
  detail?: Record<string, unknown>;
}): void {
  void controlDb
    .insert(userActions)
    .values({ ...input, detail: input.detail ?? {}, viaDomain: viaDomain() })
    .catch((error) => console.error("[audit] action log failed:", error));
}

/**
 * The activity-log kind for a schema node's lifecycle event.
 *
 * One route creates all three things a `types` row can be — a table, an M60
 * page container, a field — and the account-activity panel shows the kind
 * verbatim. "type.created" would tell a reader asking "was that me?" nothing;
 * "table.created" and "field.created" are the words they used when they did
 * it. Kept here rather than inline so the two call sites (create and delete)
 * cannot drift into naming the same node differently.
 */
export function schemaActionKind(typeKind: string, verb: "created" | "deleted"): string {
  if (typeKind === OBJECT_KIND) return `table.${verb}`;
  if (typeKind === PAGE_KIND) return `page.${verb}`;
  return `field.${verb}`;
}
