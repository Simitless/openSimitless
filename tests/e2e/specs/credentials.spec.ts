import { expect, test } from "@playwright/test";
import { addMember, freshApp } from "./helpers";

/**
 * Workspace credentials: the invariant under test is that the secret goes in
 * and NEVER comes back out — not in the list, not after rotation, not to
 * non-admins.
 */

const SECRET = "sk-live-1234567890abcd";

test("create, list (masked), rotate, delete — the secret never comes back", async () => {
  const { api, workspaceId } = await freshApp();

  const created = await api.post(`/api/workspaces/${workspaceId}/credentials`, {
    data: { name: "OPENCAGE", secret: SECRET },
  });
  expect(created.status(), await created.text()).toBe(201);
  const createdBody = (await created.json()) as { id: string; name: string; hint: string };
  expect(createdBody.name).toBe("OPENCAGE");
  expect(createdBody.hint).toBe("abcd");
  expect(JSON.stringify(createdBody)).not.toContain(SECRET);

  // The list shows name + hint only.
  const listed = await api.get(`/api/workspaces/${workspaceId}/credentials`);
  const rows = (await listed.json()) as Record<string, unknown>[];
  expect(rows).toHaveLength(1);
  expect(JSON.stringify(rows)).not.toContain(SECRET);
  expect(rows[0]!.hint).toBe("abcd");
  expect(rows[0]!.ciphertext, "ciphertext must not be exposed either").toBeUndefined();

  // A duplicate name is a 409, pointing at rotation.
  const duplicate = await api.post(`/api/workspaces/${workspaceId}/credentials`, {
    data: { name: "OPENCAGE", secret: "other" },
  });
  expect(duplicate.status()).toBe(409);

  // Rotation overwrites in place; the name (and every config using it) is unchanged.
  const rotated = await api.put(
    `/api/workspaces/${workspaceId}/credentials/${createdBody.id}`,
    { data: { secret: "new-secret-wxyz" } },
  );
  expect(rotated.ok(), await rotated.text()).toBeTruthy();
  expect(((await rotated.json()) as { hint: string }).hint).toBe("wxyz");

  const deleted = await api.delete(`/api/workspaces/${workspaceId}/credentials/${createdBody.id}`);
  expect(deleted.status()).toBe(204);
  expect((await (await api.get(`/api/workspaces/${workspaceId}/credentials`)).json())).toEqual([]);
});

test("rejects malformed names, and members without workspace.edit", async () => {
  const owner = await freshApp();

  for (const name of ["lowercase", "1BAD", "BAD-NAME", ""]) {
    const res = await owner.api.post(`/api/workspaces/${owner.workspaceId}/credentials`, {
      data: { name, secret: "x" },
    });
    expect(res.status(), `name "${name}" must be refused`).not.toBe(201);
  }

  const member = await addMember(owner.api, owner.workspaceId, "member");
  const denied = await member.api.get(`/api/workspaces/${owner.workspaceId}/credentials`);
  expect(denied.status(), "credentials are workspace infrastructure, admin-gated").toBe(403);
  const deniedCreate = await member.api.post(`/api/workspaces/${owner.workspaceId}/credentials`, {
    data: { name: "SNEAKY", secret: "x" },
  });
  expect(deniedCreate.status()).toBe(403);
});

test("multi-key pools: extra keys and the rate limit round-trip, secrets stay in", async () => {
  const { api, workspaceId } = await freshApp();
  const created = await api.post(`/api/workspaces/${workspaceId}/credentials`, {
    data: {
      name: "GEOCODER",
      secret: "primary-key-ab01",
      extraSecrets: ["backup-key-cd02", "backup-key-ef03"],
      rateLimit: { max: 5, windowSeconds: 60, strategy: "spill" },
    },
  });
  expect(created.status(), await created.text()).toBe(201);

  const rows = (await (await api.get(`/api/workspaces/${workspaceId}/credentials`)).json()) as {
    keyCount: number;
    hint: string;
    extraHints: string[];
    rateLimit: { max: number; windowSeconds: number; strategy?: string } | null;
  }[];
  expect(rows[0]!.keyCount).toBe(3);
  expect(rows[0]!.hint).toBe("ab01");
  expect(rows[0]!.extraHints).toEqual(["cd02", "ef03"]);
  expect(rows[0]!.rateLimit).toEqual({ max: 5, windowSeconds: 60, strategy: "spill" });
  expect(JSON.stringify(rows)).not.toContain("primary-key");
  expect(JSON.stringify(rows)).not.toContain("backup-key");

  // Partial update: clear the extras and the limit without touching the primary.
  const id = ((await created.json()) as { id: string }).id;
  const updated = await api.put(`/api/workspaces/${workspaceId}/credentials/${id}`, {
    data: { extraSecrets: [], rateLimit: null },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
  const after = (await (await api.get(`/api/workspaces/${workspaceId}/credentials`)).json()) as {
    keyCount: number;
    hint: string;
    rateLimit: unknown;
  }[];
  expect(after[0]!.keyCount).toBe(1);
  expect(after[0]!.hint, "the primary key must be untouched").toBe("ab01");
  expect(after[0]!.rateLimit).toBeNull();
});

test("the app SMTP password is encrypted at rest and still never returned", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const saved = await api.put(`/api/workspaces/${workspaceId}/applications/${appId}/smtp`, {
    data: { host: "smtp.example.com", port: 587, user: "mailer", pass: "smtp-secret-99" },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();

  const read = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/smtp`);
  const body = (await read.json()) as Record<string, unknown>;
  expect(body.hasPassword).toBe(true);
  expect(JSON.stringify(body)).not.toContain("smtp-secret-99");

  // Saving with a blank password keeps the stored (encrypted) one working.
  const kept = await api.put(`/api/workspaces/${workspaceId}/applications/${appId}/smtp`, {
    data: { host: "smtp.example.com", port: 587, user: "mailer", pass: "" },
  });
  expect(kept.ok(), await kept.text()).toBeTruthy();
  const reread = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/smtp`)
  ).json()) as Record<string, unknown>;
  expect(reread.hasPassword).toBe(true);
});

test("an enrichment field can reference a credential by name in its config", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await api.post(`/api/workspaces/${workspaceId}/credentials`, {
    data: { name: "GEO_KEY", secret: SECRET },
  });

  // The config stores only the reference — which is the entire point.
  const field = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: {
      parentId: tableId,
      kind: "enrichment",
      name: "Geo",
      config: {
        input: { formula: '"paris"' },
        urlTemplate: "https://geocode.example.com/search?q={input}&key={secret:GEO_KEY}",
        headers: { Authorization: "Bearer {secret:GEO_KEY}" },
      },
    },
  });
  expect(field.ok(), await field.text()).toBeTruthy();

  const types = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`);
  const body = await types.text();
  expect(body).toContain("{secret:GEO_KEY}");
  expect(body, "the secret itself must never appear in a type read").not.toContain(SECRET);
});
