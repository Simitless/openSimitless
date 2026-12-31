import type { PluginRegistry } from "@simitless/plugin-sdk";
import { sanitizeTemplateBody } from "../docTemplates";
import { filesOf, type MailFile } from "../mailAttachments";
import { fillTemplate } from "./emailTemplate";
import type { FieldRow } from "./validate";

/**
 * The emails a selection of records becomes (B166): one for each record, or
 * one for each address covering all of its records.
 */
export interface RecordMail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  files: MailFile[];
  /** Which of `records` it is about, by position. */
  about: number[];
}

export interface RecordMailInput {
  /** As the sender may see them, in the order they were chosen. */
  records: Record<string, unknown>[];
  fields: FieldRow[];
  emailFieldId: string;
  subject: string;
  body: string;
  html: boolean;
  grouped: boolean;
  /** Files every message carries. */
  files: MailFile[];
  /** Fields whose files go with their own record's message. */
  fileFieldIds: string[];
  registry: PluginRegistry;
  zone: string;
}

const EACH = /\{\{#each\}\}([\s\S]*?)\{\{\/each\}\}/g;

/** Does this body say what to repeat for each record? */
export const repeats = (body: string): boolean => body.search(EACH) !== -1;

/**
 * Fill a template for several records at once.
 *
 * What is between `{{#each}}` and `{{/each}}` is written once per record. The
 * rest is about the message as a whole: a field there reads from the first
 * record, `{{count}}` is how many there are, and `{{sum fieldId}}` adds a
 * numeric field up and writes it as the field does, currency included.
 *
 * The repeated and the unrepeated parts are filled separately and then joined,
 * so a `{{…}}` typed into a record is text and is never filled in turn.
 */
export function fillForRecords(
  template: string,
  records: Record<string, unknown>[],
  { fields, registry, zone }: Pick<RecordMailInput, "fields" | "registry" | "zone">,
): string {
  const first = records[0] ?? {};
  const whole = (part: string) =>
    part
      .split(/(\{\{\s*(?:count|sum\s+[^}]+)\s*\}\})/)
      .map((piece) => {
        if (/^\{\{\s*count\s*\}\}$/.test(piece)) return String(records.length);
        const summed = /^\{\{\s*sum\s+([^}]+?)\s*\}\}$/.exec(piece)?.[1];
        if (!summed) return fillTemplate(piece, fields, first, registry, zone);
        const values = records
          .map((record) => record[summed])
          .filter((value): value is number => typeof value === "number");
        if (values.length === 0) return "";
        // Rounded past any real precision: 0.1 + 0.2 is not what was billed.
        const total = Number(values.reduce((sum, value) => sum + value, 0).toFixed(8));
        return fillTemplate(`{{${summed}}}`, fields, { [summed]: total }, registry, zone);
      })
      .join("");

  // `split` with one capture group alternates: outside, inside, outside…
  return template
    .split(EACH)
    .map((part, index) =>
      index % 2 === 0
        ? whole(part)
        : records.map((record) => fillTemplate(part, fields, record, registry, zone)).join(""),
    )
    .join("");
}

export function composeRecordMails(input: RecordMailInput): {
  mails: RecordMail[];
  /** Records with no usable address. */
  skipped: number;
} {
  let skipped = 0;
  const groups: { to: string; about: number[] }[] = [];
  const byAddress = new Map<string, (typeof groups)[number]>();
  for (const [index, record] of input.records.entries()) {
    const raw = record[input.emailFieldId];
    if (typeof raw !== "string" || !raw.includes("@")) {
      skipped++;
      continue;
    }
    const to = raw.trim();
    // An address typed with a capital in one record is still one person.
    const known = input.grouped ? byAddress.get(to.toLowerCase()) : undefined;
    if (known) {
      known.about.push(index);
      continue;
    }
    const group = { to, about: [index] };
    byAddress.set(to.toLowerCase(), group);
    groups.push(group);
  }

  const mails = groups.map(({ to, about }) => {
    const records = about.map((index) => input.records[index]!);
    const body = fillForRecords(input.body, records, input);
    return {
      to,
      subject: fillForRecords(input.subject, records, input),
      text: input.html ? body.replaceAll(/<[^>]+>/g, "") : body,
      ...(input.html ? { html: sanitizeTemplateBody(body) } : {}),
      files: [...input.files, ...filesOf(records, input.fileFieldIds)],
      about,
    };
  });
  return { mails, skipped };
}
