import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { dataSchema } from "@simitless/core";

/**
 * Purge coverage.
 *
 * Every data-plane table is workspace-scoped, so deleting an app or a workspace
 * must delete its rows from ALL of them — anything missed leaves orphan data
 * behind (connector configs can embed API keys; a config-history row holds a
 * whole app definition including field ACLs). "Delete my workspace" has to mean
 * it, both for users and for a GDPR request.
 *
 * This is a source-level check rather than a database one: the bug it guards
 * against is a NEW table being added and simply forgotten in purge.ts, which no
 * runtime test would catch until someone audited the leftovers. It runs without
 * a database, so it cannot be skipped in CI.
 *
 * It matches `.delete(<table>)` specifically — merely naming the table (it is
 * also listed in the destructuring at the top of each function) is NOT enough,
 * or the check would pass while the delete is missing.
 */
const purgeSource = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "purge.ts"), "utf8");

/** Drizzle export names for every table in the data plane. */
const dataTables = Object.entries(dataSchema)
  .filter(([, value]) => typeof value === "object" && value !== null)
  .map(([name]) => name);

/** The body of purgeApp / purgeWorkspace, which are separate code paths. */
function scopeBody(fn: "purgeApp" | "purgeWorkspace"): string {
  const start = purgeSource.indexOf(`export async function ${fn}`);
  expect(start, `${fn} not found in purge.ts`).toBeGreaterThan(-1);
  const next = purgeSource.indexOf("export async function ", start + 1);
  return purgeSource.slice(start, next === -1 ? undefined : next);
}

const deletesFrom = (body: string, table: string) =>
  new RegExp(`\\.delete\\(\\s*${table}\\s*\\)`).test(body);

describe("purge covers every data-plane table", () => {
  it("finds the data-plane tables to check", () => {
    // Sanity: if the schema export shape changes, fail loudly rather than
    // silently checking nothing.
    expect(dataTables.length).toBeGreaterThan(5);
    expect(dataTables).toContain("entries");
    expect(dataTables).toContain("configHistory");
  });

  /**
   * Tables that exist at WORKSPACE scope only (no appId column): deleting one
   * app must not touch them, so purgeApp is exempt — purgeWorkspace still must
   * cover them. Keep this list justified, one comment per entry.
   */
  const workspaceScopedOnly = new Set([
    // API keys are shared by every app in the workspace (one INSEE key serves
    // all); they die with the workspace, not with an app.
    "credentials",
  ]);

  it.each(dataTables.filter((table) => !workspaceScopedOnly.has(table)))(
    "purgeApp deletes from %s",
    (table) => {
      expect(
        deletesFrom(scopeBody("purgeApp"), table),
        `purgeApp never calls .delete(${table}) — deleting an app would leave its rows behind`,
      ).toBe(true);
    },
  );

  it.each(dataTables)("purgeWorkspace deletes from %s", (table) => {
    expect(
      deletesFrom(scopeBody("purgeWorkspace"), table),
      `purgeWorkspace never calls .delete(${table}) — deleting a workspace would leave its rows behind`,
    ).toBe(true);
  });

  it("detects a missing delete (the guard is not vacuous)", () => {
    // A body that names the table but never deletes from it must NOT pass —
    // this is exactly how the real bug looked.
    const namedButNotDeleted = "const { configHistory } = dataSchema; await db.delete(entries);";
    expect(deletesFrom(namedButNotDeleted, "configHistory")).toBe(false);
    expect(deletesFrom(namedButNotDeleted, "entries")).toBe(true);
  });
});
