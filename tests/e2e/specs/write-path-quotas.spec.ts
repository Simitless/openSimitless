import { expect, request as pwRequest, test } from "@playwright/test";
import postgres from "postgres";
import { API_BASE, createField, entryPath, freshApp } from "./helpers";

/**
 * The entry quota binds at every door that creates a record, including the two
 * that were letting rows through.
 *
 * The workflow engine's creates once bypassed the quota entirely and were
 * fixed; the same omission was still in the **portal** create path and in the
 * **connector sync**. `writePaths.test.ts` is what stops the class coming
 * back — it reads every write path and fails on one that does not call the
 * guard. This is the other half: that the guard, once called, actually
 * refuses. A source-level check proves the call exists, never that it works.
 *
 * The portal path is the one worth walking end to end. An app with
 * `portalSignup` open mints accounts from unauthenticated requests, so an
 * unbounded create there is reachable by anybody with the link — which is a
 * cost problem for a hosted deployment and an abuse problem for a self-hosted
 * one.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

const portalPath = (workspaceId: string, appId: string) => `/portal/${workspaceId}/${appId}`;

/** Set the workspace's quota override — see `entry-quota.spec.ts` on the timing. */
async function setEntryQuota(workspaceId: string, quotaEntries: number): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`
      UPDATE workspaces
         SET settings = coalesce(settings, '{}'::jsonb) || ${sql.json({ quotaEntries })}
       WHERE id = ${workspaceId}`;
  } finally {
    await sql.end();
  }
}

async function markEmailVerified(email: string): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`UPDATE users SET email_verified = true WHERE email = ${email}`;
  } finally {
    await sql.end();
  }
}

test("a portal end-user cannot write past the workspace's entry quota", async () => {
  const maker = await freshApp();
  const { workspaceId, appId, tableId } = maker;
  const name = await createField(maker.api, workspaceId, appId, tableId, "text", "Name");

  const opened = await maker.api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true } },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();
  const exposed = await maker.api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { portal: true } } },
  );
  expect(exposed.ok(), await exposed.text()).toBeTruthy();

  const QUOTA = 3;
  await setEntryQuota(workspaceId, QUOTA);

  // The maker fills the workspace to one below its limit through the ordinary
  // API, so what the portal user meets is a quota reached by somebody else —
  // the shape a real deployment hits, and the one a per-user counter would get
  // wrong.
  for (let index = 0; index < QUOTA - 1; index++) {
    const row = await maker.api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: `maker ${index}` } },
    });
    expect(row.status(), await row.text()).toBe(201);
  }

  const stranger = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Origin: "http://localhost:5173" },
  });
  const email = `quota-portal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const signedUp = await stranger.post(`/api${portalPath(workspaceId, appId)}/signup`, {
    data: { name: "Stranger", email, password: "a-strong-password-1" },
  });
  expect(signedUp.status(), await signedUp.text()).toBe(201);
  await markEmailVerified(email);

  // One row left, so this lands: the guard must refuse at the limit, not
  // before it.
  const allowed = await stranger.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [name.id]: "within the quota" } },
  });
  expect(allowed.status(), await allowed.text()).toBe(201);

  const refused = await stranger.post(`/api${portalPath(workspaceId, appId)}/entries`, {
    data: { typeId: tableId, data: { [name.id]: "one too many" } },
  });
  expect(refused.status(), "the portal create path is bounded by the workspace quota").toBe(422);
  expect(await refused.text()).toContain(`${QUOTA}/${QUOTA}`);

  // And the workspace holds exactly its quota — a refusal that had already
  // written the row would leave the count one over and nothing to notice it.
  const listed = await maker.api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}&limit=50`);
  expect(((await listed.json()) as unknown[]).length).toBe(QUOTA);
});
