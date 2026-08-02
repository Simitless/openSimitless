import type { PluginRegistry } from "@simitless/plugin-sdk";
import { and, type SQL } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { entryTableFor } from "./entryTable";
import { fromStorage } from "./storageEncoding";
import type { FieldRow } from "./validate";

/**
 * Which stored values no longer satisfy their field — M62 P2, "data quality
 * surfaced in the table".
 *
 * Typing the values made it possible to *know* a stored value is wrong; this is
 * what a maker does about it. The report is deliberately shaped for the UI the
 * roadmap describes: a count beside the table, and issues grouped **per field
 * and per rule** so "37 records have an invalid email" is one line rather than
 * thirty-seven.
 *
 * ## Why this is a scan, and why it is bounded
 *
 * Validity is a *plugin* predicate, not a SQL one — `plugin.validate` runs
 * arbitrary code against the config — so it cannot be pushed into the query the
 * way a filter can. Rows have to be read and checked.
 *
 * The cap was measured rather than guessed. Validation itself is cheap —
 * 0.15–1.25 µs a call across the kinds, `text` slowest and `latlng` fastest —
 * so 10k rows × 5 fields is 10–60 ms of CPU. Reading and parsing the JSONB is
 * what costs. End to end against a 50k-row table with five fields:
 *
 * | rows scanned | endpoint |
 * |---|---|
 * | 10,000 (the cap) | 48–105 ms |
 * | 50,000 (the whole table) | 228–309 ms |
 *
 * Roughly linear, about 5 µs a row, so 500k rows would be ~2.5 s and 2M ~10 s —
 * for a number rendered beside a table on every view. Hence the same bound and
 * the same reasoning as `boundedCount` (DESIGN-STORAGE.md §2): past the cap the
 * honest answer is "at least this many, in the first N records", which is what
 * a quiet indicator should say anyway.
 *
 * Note what is *not* the bottleneck: Postgres. `count(*)` over the same 50k
 * rows is 7 ms. The cost is transferring 43 MB of JSONB into Node and parsing
 * it, which no index removes.
 *
 * A full, exact sweep belongs to the same machinery as the M59 conversion —
 * maker-triggered, batched, progress-reported — not to a number rendered beside
 * a table on every view.
 */

/** Rows examined before the report gives up and reports a lower bound. */
export const ISSUE_SCAN_CAP = 10_000;

/**
 * Entry ids kept per rule, so the UI can filter to the offending records
 * without the report growing to the size of the table. Past this the count is
 * still right; only the jump-to list is truncated.
 */
export const ISSUE_IDS_PER_RULE = 200;

export interface IssueRule {
  /** The plugin's message, which is what makes this a *rule* rather than a row. */
  error: string;
  count: number;
  /** Up to {@link ISSUE_IDS_PER_RULE} records, for "show me these". */
  entryIds: string[];
}

export interface FieldIssues {
  fieldId: string;
  name: string;
  kind: string;
  /** Records with an issue in this field, within the scan. */
  count: number;
  rules: IssueRule[];
}

export interface IssueReport {
  /** Records examined. */
  scanned: number;
  /** False when the cap was hit: every count is then a lower bound. */
  exact: boolean;
  /** Records with an issue in at least one field, within the scan. */
  records: number;
  /** Only fields with at least one issue, worst first. */
  fields: FieldIssues[];
}

/**
 * Scan a type's records and report what does not validate.
 *
 * `conditions` carries the caller's row-level security, and `fields` should
 * already be narrowed to what they may read — a maker must not learn that a
 * column they cannot see holds bad data, which is as much a disclosure as the
 * value itself.
 */
export async function scanIssues(
  db: DataDb,
  typeId: string,
  fields: FieldRow[],
  registry: PluginRegistry,
  conditions: SQL[],
): Promise<IssueReport> {
  const table = entryTableFor(typeId);
  const rows = await db
    .select({ id: table.id, data: table.data })
    .from(table)
    .where(and(...conditions))
    .limit(ISSUE_SCAN_CAP + 1);

  const exact = rows.length <= ISSUE_SCAN_CAP;
  const scanned = exact ? rows.length : ISSUE_SCAN_CAP;

  // One plugin lookup per field rather than per value: on a 10k × 5 scan that
  // is 5 lookups instead of 50,000.
  const checkers = fields
    .map((field) => ({ field, plugin: registry.getFieldType(field.kind) }))
    .filter((entry) => entry.plugin !== undefined);

  const byField = new Map<string, Map<string, IssueRule>>();
  const counts = new Map<string, number>();
  let records = 0;

  for (const row of rows.slice(0, scanned)) {
    const data = fromStorage(fields, row.data);
    let rowHasIssue = false;
    for (const { field, plugin } of checkers) {
      const value = data[field.id];
      // An absent value is not an issue: "required" is a separate rule the
      // write path owns, and reporting every empty cell would drown the signal
      // this report exists to give.
      if (value === undefined || value === null) continue;
      const verdict = plugin!.validate(value, (field.config ?? {}) as Record<string, unknown>);
      if (verdict.ok) continue;

      rowHasIssue = true;
      counts.set(field.id, (counts.get(field.id) ?? 0) + 1);
      const rules = byField.get(field.id) ?? new Map<string, IssueRule>();
      byField.set(field.id, rules);
      const message = verdict.message ?? "invalid value";
      const rule = rules.get(message) ?? { error: message, count: 0, entryIds: [] };
      rule.count += 1;
      if (rule.entryIds.length < ISSUE_IDS_PER_RULE) rule.entryIds.push(row.id);
      rules.set(message, rule);
    }
    if (rowHasIssue) records += 1;
  }

  const report: FieldIssues[] = [];
  for (const field of fields) {
    const rules = byField.get(field.id);
    if (!rules) continue;
    report.push({
      fieldId: field.id,
      name: field.name,
      kind: field.kind,
      count: counts.get(field.id) ?? 0,
      rules: [...rules.values()].sort((a, b) => b.count - a.count),
    });
  }
  report.sort((a, b) => b.count - a.count);

  return { scanned, exact, records, fields: report };
}

/** What a proposed config edit would do to the values already stored. */
export interface ConfigImpact {
  scanned: number;
  exact: boolean;
  /** Records holding a value in this field at all. */
  withValue: number;
  /** Records whose value the new config would refuse. */
  stranded: number;
  /** A few of them, so the warning shows what rather than only how many. */
  samples: { entryId: string; value: unknown; error: string }[];
}

/**
 * What a config edit would strand — the warning a maker gets *before* saving.
 *
 * ## Why this is a warning and not a migration
 *
 * The roadmap's P2 asks for "migrated where possible", pointing at the M59
 * conversion machinery, which does exactly that for a **kind** change. Run
 * against a config change it answers "not possible" every time, and that is
 * structural rather than a gap in the plugins. Measured across the realistic
 * edits — an option removed or renamed, a rating max lowered, slider bounds
 * narrowed, a `maxLength` added, `maxTags` lowered — every one that strands a
 * value reports no migration; the ones that migrate are the ones where nothing
 * was stranded.
 *
 * The reason: a **kind** change bridges two representations of the same fact,
 * so `toText` and `deserialize` can translate ("42" ↔ 42). A **config** change
 * narrows what is acceptable without saying what the value should become
 * instead. Deleting "draft" from a dropdown does not say which remaining option
 * that record meant, and nothing except the person who edited the field could
 * know.
 *
 * So the platform does the other half of the sentence — "where migration cannot
 * preserve meaning, the value is marked, not dropped" — which P1's invalid cell
 * and the issue report already deliver. What was missing is telling the maker
 * *while they can still reconsider*. Hence this: same bounded scan, run against
 * a config that has not been saved.
 */
export async function scanConfigImpact(
  db: DataDb,
  typeId: string,
  fields: FieldRow[],
  field: FieldRow,
  proposedConfig: Record<string, unknown>,
  registry: PluginRegistry,
  conditions: SQL[],
): Promise<ConfigImpact> {
  const plugin = registry.getFieldType(field.kind);
  const table = entryTableFor(typeId);
  const rows = await db
    .select({ id: table.id, data: table.data })
    .from(table)
    .where(and(...conditions))
    .limit(ISSUE_SCAN_CAP + 1);

  const exact = rows.length <= ISSUE_SCAN_CAP;
  const scanned = exact ? rows.length : ISSUE_SCAN_CAP;
  const impact: ConfigImpact = { scanned, exact, withValue: 0, stranded: 0, samples: [] };
  if (!plugin) return impact;

  for (const row of rows.slice(0, scanned)) {
    const value = fromStorage(fields, row.data)[field.id];
    if (value === undefined || value === null) continue;
    impact.withValue += 1;
    // Only values the *current* config accepts can be stranded by the edit.
    // One the field already refuses is an existing issue, and reporting it here
    // would blame this edit for something it did not do.
    if (!plugin.validate(value, (field.config ?? {}) as Record<string, unknown>).ok) continue;
    const verdict = plugin.validate(value, proposedConfig);
    if (verdict.ok) continue;
    impact.stranded += 1;
    if (impact.samples.length < 5)
      impact.samples.push({
        entryId: row.id,
        value,
        error: verdict.message ?? "invalid value",
      });
  }
  return impact;
}
