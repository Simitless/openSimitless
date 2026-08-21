import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createApp, createField, createTable, createWorkspace, entryPath, signUp } from "./helpers";

/**
 * A plan that changes a limit, enforced by the open platform.
 *
 * The platform already had this idea exactly once — the AI tier asks whether
 * `workspaces.settings.plan` is on the `AI_PAID_PLANS` list — so a plan could
 * make AI cheaper and could not make a workspace bigger. `PLAN_LIMITS`
 * generalises the mechanism that works instead of adding a second one beside
 * it, and this spec is the proof that the enforcement half really lives here:
 * billing is somebody else's repo, but the route that refuses is this one.
 *
 * The plan is set by writing the control database directly, the same approach
 * `entry-quota.spec.ts` takes for its override — these accounts are not
 * platform admins, and the API for setting a plan is deliberately an operator
 * surface.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/**
 * The settings, written before anything reads them.
 *
 * `entitlementsFor` caches a workspace's settings for thirty seconds, and the
 * first read is earlier than it looks: **creating an app** checks the app
 * quota, which resolves entitlements and fills the cache. So `freshApp()` —
 * which creates a workspace, an app and a table — would cache "no plan"
 * before this could write one, and the spec would be asserting the TTL rather
 * than the feature. Hence the workspace is built a step at a time below, with
 * the plan set while only the workspace exists.
 */
async function setPlan(
  workspaceId: string,
  settings: { plan?: string; quotaEntries?: number },
): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`
      UPDATE workspaces
         SET settings = coalesce(settings, '{}'::jsonb) || ${sql.json(settings)}
       WHERE id = ${workspaceId}`;
  } finally {
    await sql.end();
  }
}

/** The plan `playwright.config.ts` configures: one entry, and nothing else. */
const TINY_PLAN = "e2e-tiny";

/** A workspace whose settings are in place before any app or record exists. */
async function plannedApp(settings: { plan?: string; quotaEntries?: number }) {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  await setPlan(workspace.id, settings);
  const app = await createApp(api, workspace.id);
  const table = await createTable(api, workspace.id, app.id);
  return { api, workspaceId: workspace.id, appId: app.id, tableId: table.id };
}

test("a plan's limit is enforced on the write path", async () => {
  const { api, workspaceId, appId, tableId } = await plannedApp({ plan: TINY_PLAN });
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const create = (value: string) =>
    api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: value } },
    });

  const first = await create("within the plan");
  expect(first.ok(), await first.text()).toBeTruthy();

  // The deployment default is 0 — unlimited — so without the plan being read
  // this second create succeeds and the test fails.
  const second = await create("over the plan");
  expect(second.status(), "the plan's entry limit was not enforced").toBe(403);
  expect((await second.text()).toLowerCase()).toContain("quota");
});

test("an operator's override outranks the plan", async () => {
  // Support raised somebody's ceiling for a reason; a plan change must not
  // quietly undo it. Both values are set before the first write, so this is
  // the resolution order rather than a cache artefact.
  const { api, workspaceId, appId, tableId } = await plannedApp({
    plan: TINY_PLAN,
    quotaEntries: 0,
  });
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  for (const value of ["one", "two", "three"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: value } },
    });
    expect(created.ok(), `"${value}" was refused: ${await created.text()}`).toBeTruthy();
  }
});

test("a workspace on no plan is unaffected", async () => {
  // The open build's behaviour has to be exactly what it was: PLAN_LIMITS is
  // set in this environment, and a workspace that is on no plan must still
  // see the deployment default.
  const { api, workspaceId, appId, tableId } = await plannedApp({});
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  for (const value of ["one", "two"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
});
