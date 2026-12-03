import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { controlSchema, dataSchema } from "@simitless/core";

/**
 * Purge coverage.
 *
 * Every data-plane table is workspace-scoped, so deleting an app must delete
 * its rows from ALL of them — anything missed leaves orphan data behind
 * (connector configs can embed API keys; a config-history row holds a whole app
 * definition including field ACLs). "Delete this app" has to mean it, both for
 * users and for a GDPR request.
 *
 * Deleting a WORKSPACE is no longer a list at all: it owns a schema, so the
 * purge drops it. See the test for that below — the guarantee moved from
 * "someone remembered every table" to "there is nothing left to remember".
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
    expect(dataTables).toContain("entriesHistory");
    expect(dataTables).toContain("configHistory");
  });

  /**
   * Records are not in this list, because they are not in `dataSchema`: each
   * type owns a table, and purging an app DROPS those rather than deleting
   * rows from a shared one. The list-of-tables check above cannot see them, so
   * it is checked separately — a purge that forgot this would leave a table
   * per type behind in the catalog forever, which is the growth the reaper and
   * the relation ceiling exist to prevent.
   */
  it("purgeApp drops each of the app's type tables", () => {
    const body = scopeBody("purgeApp");
    expect(body).toMatch(/dropTypeTable\(/);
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

  /**
   * `purgeWorkspace` no longer has a list to check.
   *
   * It used to delete from all fifteen tables in dependency order, and this
   * test existed because that list had to be kept in step with the schema by
   * hand — the day someone added a table and forgot it was the day deleting a
   * workspace started leaving rows behind. A workspace now owns a Postgres
   * schema, so purging it is one `DROP SCHEMA … CASCADE`, which cannot miss a
   * table that exists.
   *
   * The guarantee is stronger and the check is different: assert that it drops
   * the schema and does NOT go back to enumerating tables, because a
   * half-and-half version would be the worst of both.
   */
  it("purgeWorkspace drops the schema instead of enumerating tables", () => {
    const body = scopeBody("purgeWorkspace");
    expect(body).toMatch(/dropWorkspaceSchema\(/);
    const enumerated = dataTables.filter((table) => deletesFrom(body, table));
    expect(
      enumerated,
      "purgeWorkspace deletes individual tables again — the schema drop already covers them, " +
        "and a partial list is how the old bug worked",
    ).toEqual([]);
  });

  it("detects a missing delete (the guard is not vacuous)", () => {
    // A body that names the table but never deletes from it must NOT pass —
    // this is exactly how the real bug looked.
    const namedButNotDeleted = "const { configHistory } = dataSchema; await db.delete(wizards);";
    expect(deletesFrom(namedButNotDeleted, "configHistory")).toBe(false);
    expect(deletesFrom(namedButNotDeleted, "wizards")).toBe(true);
  });
});

/**
 * B148 — the same guard for the control plane, where it was missing.
 *
 * A control-plane table that names an app cannot have a foreign key to it:
 * the app is in the workspace's own database. So nothing but `purgeApp`
 * removes its rows when the app goes, and for a long time `purgeApp` knew of
 * none of them. Domains were found first (B123), invitations were written
 * with the delete (B147), and grants, organisations, prospects and page
 * shares were found by reading the schema for the column (B148).
 *
 * This reads the schema for the column too, so the next table does not wait
 * to be found. Every control-plane table with an `appId` is either deleted
 * from in `purgeApp` or listed below with why it outlives its app.
 */
describe("purgeApp accounts for every control-plane table that names an app", () => {
  const namesAnApp = Object.entries(controlSchema)
    .filter(([, value]) => typeof value === "object" && value !== null && "appId" in value)
    .map(([name]) => name);

  /**
   * Tables whose rows are meant to outlive the app they name. Keep this list
   * justified, one comment per entry.
   */
  const outlivesItsApp = new Set([
    // A listing is a snapshot other workspaces install from, and it is not
    // only the app's: on a commercial build a price row and every buyer's
    // purchase point at the listing's id (`marketplaceListing.ts`). Taking
    // it down is a decision with a seller and buyers in it, and deleting a
    // working copy of the app is not that decision. What is wrong today is
    // that the only screen that can unpublish it is the deleted app's own
    // settings; that is an open question for the owner, not a purge.
    "marketplaceListings",
    // "This copy was sold, not given" (migration 0053). It is read for a
    // live app, and for a listing published from one (`withSource`,
    // `marketplaceCommerce.ts`). A listing outlives its app, so the row that
    // says where the listing's app came from has to as well.
    "marketplaceInstalls",
  ]);

  const deletesFromControl = (body: string, table: string) =>
    new RegExp(`\\.delete\\(\\s*(controlSchema\\.)?${table}\\s*\\)`).test(body);

  it("finds the tables to check", () => {
    // If the schema's export shape changes, fail rather than check nothing.
    expect(namesAnApp).toEqual(
      expect.arrayContaining(["appGrants", "customDomains", "portalInvitations"]),
    );
    for (const kept of outlivesItsApp) expect(namesAnApp).toContain(kept);
  });

  it.each(
    Object.keys(controlSchema).filter(
      (name) => namesAnApp.includes(name) && !outlivesItsApp.has(name),
    ),
  )("purgeApp deletes from %s", (table) => {
    expect(
      deletesFromControl(scopeBody("purgeApp"), table),
      `purgeApp never deletes from ${table}: deleting an app would leave its rows in the ` +
        "control database. Delete them there, or say in `outlivesItsApp` why they stay.",
    ).toBe(true);
  });

  it("does not delete what is meant to stay", () => {
    for (const kept of outlivesItsApp) {
      expect(deletesFromControl(scopeBody("purgeApp"), kept), kept).toBe(false);
    }
  });

  it("is not satisfied by a table that is only named", () => {
    const named = "const { appGrants } = controlSchema; await controlDb.delete(prospects);";
    expect(deletesFromControl(named, "appGrants")).toBe(false);
    expect(deletesFromControl(named, "prospects")).toBe(true);
    expect(
      deletesFromControl("controlDb.delete(controlSchema.customDomains)", "customDomains"),
    ).toBe(true);
  });
});
