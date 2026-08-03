import type { DataDb } from "../../db/routing";
import { acquireSecrets } from "../credentialPool";
import { secretRefsIn, substituteSecrets } from "../credentials";

/**
 * Resolve `{secret:NAME}` references in a connector's config before it
 * reaches `ConnectorPlugin.fetchRows` — the same "resolve at fetch time,
 * never through configs" rule `enrich.ts` follows for enrichment fields.
 * `connectors.config` is stored as plain, unencrypted JSON (it's workspace
 * data a maker edits directly), so a raw API key typed into it would sit in
 * the clear in the database; a `{secret:NAME}` reference into the encrypted
 * credential store is the only form that belongs there.
 *
 * Only top-level string values are scanned — every connector shipped today
 * (`http-json`, `csv-url`, `airtable`, `notion`) needs at most one bearer
 * token in one config key, so this deliberately does not walk into nested
 * objects the way `enrich.ts`'s per-header substitution does.
 */
export async function resolveConnectorSecrets(
  db: DataDb,
  workspaceId: string,
  config: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const stringEntries = Object.entries(config).filter(
    (pair): pair is [string, string] => typeof pair[1] === "string",
  );
  const names = stringEntries.flatMap(([, value]) => secretRefsIn(value));
  if (names.length === 0) return config;
  const resolved = await acquireSecrets(db, workspaceId, names);
  const next = { ...config };
  for (const [key, value] of stringEntries) {
    next[key] = substituteSecrets(value, resolved);
  }
  return next;
}
