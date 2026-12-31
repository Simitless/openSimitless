import { dataSchema } from "@simitless/core";
import { and, eq, inArray } from "drizzle-orm";
import type { DataDb } from "../db/routing";

const { entryEmails } = dataSchema;

/** A message, and the records it was about. */
export interface SentAboutEntries {
  entryIds: string[];
  recipient: string;
  subject: string;
  body: string;
  files: string[];
  status: "sent" | "logged" | "failed";
  error?: string;
}

/** Enough to know what was said; not a second store of whole newsletters. */
const MAX_BODY = 10_000;

/**
 * Keep what was sent about a record with the record (B168).
 *
 * Never throws: the messages have gone by the time this runs, and a request
 * that answered with an error would be sent again.
 */
export async function recordEntryEmails(
  db: DataDb,
  where: { workspaceId: string; appId: string; typeId: string; sentBy: string | null },
  mails: SentAboutEntries[],
): Promise<void> {
  const rows = mails.flatMap(({ entryIds, body, ...mail }) =>
    entryIds.map((entryId) => ({ ...where, ...mail, entryId, body: body.slice(0, MAX_BODY) })),
  );
  if (rows.length === 0) return;
  try {
    await db.insert(entryEmails).values(rows);
  } catch (error) {
    console.error("[email] sent, but not kept on the record:", error);
  }
}

/** A deleted record's emails go with it, as its comments do. */
export async function forgetEntryEmails(
  db: DataDb,
  workspaceId: string,
  entryIds: string[],
): Promise<void> {
  if (entryIds.length === 0) return;
  await db
    .delete(entryEmails)
    .where(and(eq(entryEmails.workspaceId, workspaceId), inArray(entryEmails.entryId, entryIds)));
}
