import { expect, test } from "@playwright/test";
import { API_BASE, createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B15 — per-type public create links (legacy `?createRecord=<secret>`):
 * a secret URL that lets ANYONE submit one kind of record, without the app
 * being open. The secret is server-minted, rotatable and revocable.
 */

test("mint → anonymous submit → rotate kills the old secret", async ({ request }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name", {
    required: true,
  });

  const minted = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
    { data: {} },
  );
  expect(minted.ok(), await minted.text()).toBeTruthy();
  const { secret } = (await minted.json()) as { secret: string };
  expect(secret.length).toBeGreaterThanOrEqual(20);

  // The anonymous context (no session cookie) reads the form schema…
  const meta = await request.get(`${API_BASE}/api/create-link/${workspaceId}/${secret}`);
  expect(meta.ok(), await meta.text()).toBeTruthy();
  const body = (await meta.json()) as { tableName: string; fields: { id: string }[] };
  expect(body.fields.some((field) => field.id === name.id)).toBeTruthy();

  // …and submits. Validation still applies.
  const invalid = await request.post(`${API_BASE}/api/create-link/${workspaceId}/${secret}`, {
    data: { data: {} },
  });
  expect(invalid.status(), "required field enforced for anonymous submitters").toBe(422);

  const created = await request.post(`${API_BASE}/api/create-link/${workspaceId}/${secret}`, {
    data: { data: { [name.id]: "From the poster" } },
  });
  expect(created.status(), await created.text()).toBe(201);

  // The record landed, attributed to nobody.
  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  // Without ?resolve=refs the list endpoint returns the BARE rows array.
  const rows = (await list.json()) as { data: Record<string, unknown> }[];
  expect(rows.some((row) => dataOf(row)[name.id] === "From the poster")).toBeTruthy();

  // Rotate: new secret works, old one is dead.
  const rotated = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
    { data: {} },
  );
  const { secret: fresh } = (await rotated.json()) as { secret: string };
  expect(fresh).not.toBe(secret);
  const stale = await request.get(`${API_BASE}/api/create-link/${workspaceId}/${secret}`);
  expect(stale.status()).toBe(404);
  const alive = await request.get(`${API_BASE}/api/create-link/${workspaceId}/${fresh}`);
  expect(alive.ok()).toBeTruthy();
});

test("revoke kills the link; garbage secrets 404; fields can't be linked", async ({ request }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const field = await createField(api, workspaceId, appId, tableId, "text", "Note");

  // A field is not a table — no create link on it.
  const onField = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${field.id}/create-link`,
    { data: {} },
  );
  expect(onField.status()).toBe(400);

  const minted = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
    { data: {} },
  );
  const { secret } = (await minted.json()) as { secret: string };

  const revoked = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
  );
  expect(revoked.status()).toBe(204);
  const dead = await request.post(`${API_BASE}/api/create-link/${workspaceId}/${secret}`, {
    data: { data: {} },
  });
  expect(dead.status()).toBe(404);

  const garbage = await request.get(`${API_BASE}/api/create-link/${workspaceId}/not-a-secret`);
  expect(garbage.status()).toBe(404);
});
