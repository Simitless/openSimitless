import { asFileMeta } from "@simitless/field-files";
import type { EmailAttachment } from "@simitless/plugin-sdk";
import { storage } from "./storage";
import { storageKeyOf, storageKeyPartsOf } from "./storageKeys";

/**
 * Files that go out with an email (B166).
 *
 * Named by the URL a record or an upload already holds and read from storage
 * when the message is sent, one message at a time: a hundred messages with a
 * hundred different files must not all be in memory at once.
 */

export interface MailFile {
  url: string;
  name: string;
  mime?: string;
}

/**
 * The most one message may carry. Mail servers commonly stop at 25 MB, and
 * base64 makes a file a third bigger on the wire, so 15 is what gets through.
 */
export const MAX_ATTACHED_MB = 15;

/** The files in the named fields of a record, each once. */
export function filesOf(records: Record<string, unknown>[], fieldIds: string[]): MailFile[] {
  const found = new Map<string, MailFile>();
  for (const record of records)
    for (const fieldId of fieldIds) {
      const value = record[fieldId];
      for (const item of Array.isArray(value) ? value : [value]) {
        const file = asFileMeta(item);
        if (file) found.set(file.url, { url: file.url, name: file.name, mime: file.mime });
      }
    }
  return [...found.values()];
}

/**
 * Read the files, or throw why the message cannot go.
 *
 * All or nothing: "please find attached" with nothing attached is worse than a
 * message the sender is told did not leave.
 */
export async function readMailFiles(
  workspaceId: string,
  files: MailFile[],
  read: (key: string, maxBytes: number) => Promise<Buffer | "too-large" | null> = (key, max) =>
    storage.read(key, max),
): Promise<EmailAttachment[]> {
  const attachments: EmailAttachment[] = [];
  let left = MAX_ATTACHED_MB * 1024 * 1024;
  for (const file of files) {
    // The URL is request data, or was once. A file field also accepts any web
    // address, and fetching those would be a request made on a stranger's say-so.
    const key = storageKeyOf(file.url);
    if (!key || storageKeyPartsOf(file.url)?.workspaceId !== workspaceId)
      throw new Error(`"${file.name}" is not a file stored in this workspace`);
    const content = await read(key, left);
    if (content === null) throw new Error(`"${file.name}" is no longer in storage`);
    if (content === "too-large")
      throw new Error(`the attachments are over ${MAX_ATTACHED_MB} MB together`);
    left -= content.byteLength;
    attachments.push({
      filename: file.name,
      content,
      ...(file.mime ? { contentType: file.mime } : {}),
    });
  }
  return attachments;
}
