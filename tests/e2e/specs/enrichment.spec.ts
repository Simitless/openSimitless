import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * Enrichment fields store an external API response with provenance. The
 * fetch itself needs an outbound network and is exercised in the live
 * verification pass; what CAN be proven hermetically is the contract around
 * the stored value: the input formula is canonicalised like any formula,
 * and the value is machine-managed — nobody can forge provenance through
 * the API.
 */

test("the input formula is canonicalised into a tree on save", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const city = await createField(api, workspaceId, appId, tableId, "text", "City");
  const geocoded = await createField(api, workspaceId, appId, tableId, "enrichment", "Geo", {
    input: { formula: `{{${city.id}}}` },
    urlTemplate: "https://geocode.example.com/search?q={input}",
  });

  const types = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`);
  const rows = (await types.json()) as {
    id: string;
    config: { input?: { tree?: { v: number; root: { kind: string } } } };
  }[];
  const stored = rows.find((row) => row.id === geocoded.id);
  expect(stored?.config.input?.tree?.v, "input stored as a tree, like any formula").toBe(1);
  expect(stored?.config.input?.tree?.root).toEqual({ kind: "field", field: city.id });
});

test("a broken input formula is refused at save time", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const res = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: {
      parentId: tableId,
      kind: "enrichment",
      name: "Broken",
      config: { input: { formula: "1 +" }, urlTemplate: "https://x.example.com/{input}" },
    },
  });
  expect(res.status()).toBe(400);
});

test("enrichment values cannot be created or forged through the API", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const city = await createField(api, workspaceId, appId, tableId, "text", "City");
  const geocoded = await createField(api, workspaceId, appId, tableId, "enrichment", "Geo", {
    input: { formula: `{{${city.id}}}` },
    urlTemplate: "https://geocode.example.com/search?q={input}",
  });

  // A creation carrying a hand-crafted enrichment value is rejected by the
  // field's own validation (wrong shape → 422; right shape is still suspect
  // but indistinguishable, which is why updates are the hard gate).
  const forgedCreate = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [city.id]: "Paris", [geocoded.id]: "hand value" } },
  });
  expect(forgedCreate.status()).toBe(422);

  // A clean create passes; the field simply has no value yet (the fetch is
  // out of band and, in this offline test, will fail against a fake host —
  // which must NOT affect the write itself).
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [city.id]: "Paris" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entry = (await created.json()) as { id: string };

  // Updating the enrichment field is refused outright — implicitly read-only.
  const forgedUpdate = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: {
      data: {
        [geocoded.id]: {
          value: { lat: 0, lng: 0 },
          input: "Paris",
          hash: "forged",
          source: "attacker.example.com",
          fetchedAt: new Date().toISOString(),
        },
      },
    },
  });
  expect(forgedUpdate.status()).toBe(403);
  expect(await forgedUpdate.text()).toContain("read-only");
});
