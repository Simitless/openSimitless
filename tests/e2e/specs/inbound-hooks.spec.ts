import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, addMember, createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * Inbound webhooks: an external system POSTs JSON to a secret URL and a
 * record appears — the inverse of the outbound webhook action.
 */

async function hookFixture() {
  const fixture = await freshApp();
  const { api, workspaceId, appId, tableId } = fixture;
  const email = await createField(api, workspaceId, appId, tableId, "email", "Email");
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const plan = await createField(api, workspaceId, appId, tableId, "text", "Plan");
  return { ...fixture, emailField: email.id, nameField: name.id, planField: plan.id };
}

const hookPath = (workspaceId: string, appId: string, typeId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/inbound-hook`;

/** An external sender: no session, no cookies — just the secret URL. */
async function sender() {
  return pwRequest.newContext({ baseURL: API_BASE });
}

test("a mapped payload creates a record; the match field turns repeats into updates", async () => {
  const { api, workspaceId, appId, tableId, emailField, nameField, planField } =
    await hookFixture();

  const minted = await api.post(hookPath(workspaceId, appId, tableId), {
    data: {
      map: { email: emailField, "customer.name": nameField, plan: planField },
      matchFieldId: emailField,
    },
  });
  expect(minted.status(), await minted.text()).toBe(201);
  const { url } = (await minted.json()) as { secret: string; url: string };

  const external = await sender();

  // A realistic third-party payload: nested, and carrying keys we never
  // mapped — which must be ignored rather than refused.
  const created = await external.post(url, {
    data: {
      email: "ada@example.com",
      customer: { name: "Ada Lovelace" },
      plan: "pro",
      livemode: true,
      metadata: { source: "zapier" },
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  expect(await created.json()).toMatchObject({ ok: true, action: "created" });

  // The same customer again, with one field changed: updates, not duplicates.
  const updated = await external.post(url, {
    data: { email: "ada@example.com", plan: "enterprise" },
  });
  expect(updated.status(), await updated.text()).toBe(200);
  expect(await updated.json()).toMatchObject({ ok: true, action: "updated" });

  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { data: Record<string, unknown> }[];
  expect(rows).toHaveLength(1);
  expect(dataOf(rows[0]!)[emailField]).toBe("ada@example.com");
  expect(dataOf(rows[0]!)[planField]).toBe("enterprise");
  // The name arrived only in the first delivery and must survive the update.
  expect(dataOf(rows[0]!)[nameField]).toBe("Ada Lovelace");
});

test("refusals: bad payloads, unmapped deliveries, and field validation", async () => {
  const { api, workspaceId, appId, tableId, emailField } = await hookFixture();
  const { url } = (await (
    await api.post(hookPath(workspaceId, appId, tableId), {
      data: { map: { email: emailField } },
    })
  ).json()) as { url: string };
  const external = await sender();

  const notAnObject = await external.post(url, { data: [1, 2, 3] });
  expect(notAnObject.status()).toBe(400);

  const nothingMapped = await external.post(url, { data: { unrelated: "x" } });
  expect(nothingMapped.status()).toBe(422);

  // The field's own validation still applies — a hook is not a bypass.
  const invalid = await external.post(url, { data: { email: "not-an-email" } });
  expect(invalid.status()).toBe(422);
});

test("the secret is the authorisation, and rotating or revoking kills the old URL", async () => {
  const { api, workspaceId, appId, tableId, emailField } = await hookFixture();
  const first = (await (
    await api.post(hookPath(workspaceId, appId, tableId), { data: { map: { email: emailField } } })
  ).json()) as { url: string };
  const external = await sender();

  expect((await external.post(first.url, { data: { email: "a@example.com" } })).status()).toBe(201);

  // Rotating mints a new secret; the old URL stops working.
  const second = (await (
    await api.post(hookPath(workspaceId, appId, tableId), { data: { map: { email: emailField } } })
  ).json()) as { url: string };
  expect(second.url).not.toBe(first.url);
  expect((await external.post(first.url, { data: { email: "b@example.com" } })).status()).toBe(404);
  expect((await external.post(second.url, { data: { email: "b@example.com" } })).status()).toBe(
    201,
  );

  // Revoking kills it too, and a wrong secret is indistinguishable from a
  // revoked one — a prober learns nothing.
  const revoked = await api.delete(hookPath(workspaceId, appId, tableId));
  expect(revoked.status()).toBe(204);
  expect((await external.post(second.url, { data: { email: "c@example.com" } })).status()).toBe(
    404,
  );
  expect(
    (await external.post(`/api/hooks/${workspaceId}/never-a-real-secret`, { data: {} })).status(),
  ).toBe(404);
});

test("minting is gated, and a mapping must point at this table's own fields", async () => {
  const { api, workspaceId, appId, tableId, emailField } = await hookFixture();

  // A field of a DIFFERENT table must not be a valid target.
  const other = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "object", name: "Other" },
  });
  const otherTableId = ((await other.json()) as { id: string }).id;
  const foreign = await createField(api, workspaceId, appId, otherTableId, "text", "Foreign");
  const stray = await api.post(hookPath(workspaceId, appId, tableId), {
    data: { map: { x: foreign.id } },
  });
  expect(stray.status()).toBe(400);
  expect(await stray.text()).toContain("not a field of this table");

  // A plain member cannot mint one (schema.edit gate).
  const member = await addMember(api, workspaceId, "member");
  const denied = await member.api.post(hookPath(workspaceId, appId, tableId), {
    data: { map: { email: emailField } },
  });
  expect(denied.status()).toBe(403);
});
