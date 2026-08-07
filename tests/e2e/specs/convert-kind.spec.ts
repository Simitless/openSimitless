import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * M59 field-kind conversion (legacy data/dataMigration): change a field's
 * kind and convert stored values with it — preview first, lossy drops
 * declared, kind flipped only after the sweep.
 */

function convertPath(workspaceId: string, appId: string, typeId: string): string {
  return `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/convert`;
}

test("text → number: preview counts the lossy drops, the real run converts", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "text", "Amount");

  for (const value of ["12.5", "42", "not a number"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [amount.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  // One row without the field at all — must not count.
  await api.post(entryPath(workspaceId, appId), { data: { typeId: tableId, data: {} } });

  // Dry run: nothing written, honest numbers.
  const previewRes = await api.post(convertPath(workspaceId, appId, amount.id), {
    data: { kind: "number", dryRun: true },
  });
  expect(previewRes.ok(), await previewRes.text()).toBeTruthy();
  const preview = (await previewRes.json()) as {
    dryRun: boolean;
    withValue: number;
    converted: number;
    dropped: number;
    samples: { before: unknown; after: unknown }[];
  };
  expect(preview.dryRun).toBe(true);
  expect(preview.withValue).toBe(3);
  expect(preview.converted).toBe(2);
  expect(preview.dropped).toBe(1);
  expect(preview.samples.length).toBeGreaterThan(0);

  // The dry run changed nothing.
  const typesAfterPreview = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/types`,
  );
  const stillText = ((await typesAfterPreview.json()) as { id: string; kind: string }[]).find(
    (row) => row.id === amount.id,
  );
  expect(stillText?.kind).toBe("text");

  // Real run: values converted, the unconvertible one dropped, kind flipped.
  const runRes = await api.post(convertPath(workspaceId, appId, amount.id), {
    data: { kind: "number" },
  });
  expect(runRes.ok(), await runRes.text()).toBeTruthy();

  const types = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`);
  const flipped = ((await types.json()) as { id: string; kind: string }[]).find(
    (row) => row.id === amount.id,
  );
  expect(flipped?.kind).toBe("number");

  const list = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries?typeId=${tableId}`,
  );
  // Without ?resolve=refs the list endpoint returns the BARE rows array.
  const rows = (await list.json()) as { data: Record<string, unknown> }[];
  const values = rows.map((row) => dataOf(row)[amount.id]).filter((v) => v !== undefined);
  expect(values.sort()).toEqual([12.5, 42]);
});

test("text → select: options are seeded from the data, values kept", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const priority = await createField(api, workspaceId, appId, tableId, "text", "Priority");

  for (const value of ["High", "Low", "High", "Medium"]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [priority.id]: value } },
    });
  }

  const res = await api.post(convertPath(workspaceId, appId, priority.id), {
    data: { kind: "dropdownselect" },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const result = (await res.json()) as {
    converted: number;
    dropped: number;
    options?: string[];
  };
  expect(result.dropped, "every value matches a seeded option").toBe(0);
  expect(result.converted).toBe(4);
  expect(result.options?.sort()).toEqual(["High", "Low", "Medium"]);

  const types = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`);
  const flipped = (
    (await types.json()) as { id: string; kind: string; config: { options?: string[] } }[]
  ).find((row) => row.id === priority.id);
  expect(flipped?.kind).toBe("dropdownselect");
  expect(flipped?.config.options?.sort()).toEqual(["High", "Low", "Medium"]);
});

test("refusals: computed fields, unknown kinds, converting to itself", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const price = await createField(api, workspaceId, appId, tableId, "number", "Price");
  const calc = await createField(api, workspaceId, appId, tableId, "calculation", "Total", {
    formula: `{{${price.id}}} * 2`,
  });

  const computed = await api.post(convertPath(workspaceId, appId, calc.id), {
    data: { kind: "text" },
  });
  expect(computed.status()).toBe(400);

  const unknown = await api.post(convertPath(workspaceId, appId, price.id), {
    data: { kind: "no-such-kind" },
  });
  expect(unknown.status()).toBe(400);

  const same = await api.post(convertPath(workspaceId, appId, price.id), {
    data: { kind: "number" },
  });
  expect(same.status()).toBe(400);

  const table = await api.post(convertPath(workspaceId, appId, tableId), {
    data: { kind: "text" },
  });
  expect(table.status()).toBe(400);
});

/**
 * M59's last open item: converting a file field.
 *
 * It stayed open not because the converter could not do it, but because
 * nothing in the platform could delete a stored object — legacy deleted them
 * inline as it converted, and there was no `remove` to call. With the orphan
 * sweep in place, a file field converts away and its objects are marked.
 *
 * One direction only. `toText` on a file gives its name, which is a
 * reasonable thing to keep as text; no amount of text becomes a file.
 */
test("a file field converts away, and nothing converts into one", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const attachment = await createField(api, workspaceId, appId, tableId, "image", "Photo");
  const note = await createField(api, workspaceId, appId, tableId, "text", "Note");

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: {
        [attachment.id]: {
          url: `/files/${workspaceId}/photo.png`,
          name: "photo.png",
          size: 12,
          mime: "image/png",
        },
        [note.id]: "hello",
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  // Nothing converts INTO a file field, whatever the source.
  const intoFile = await api.post(convertPath(workspaceId, appId, note.id), {
    data: { kind: "image" },
  });
  expect(intoFile.status(), "text should not become a file").toBe(400);

  // Away from one: allowed, and the name survives as text.
  const away = await api.post(convertPath(workspaceId, appId, attachment.id), {
    data: { kind: "text" },
  });
  expect(away.status(), await away.text()).toBe(200);

  const listed = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries?typeId=${tableId}`,
  );
  // A bare array, not `{entries}`. Destructuring the latter out of an array
  // does not fail — it picks up `Array.prototype.entries`, whose `[0]` is
  // undefined — so the mistake surfaced as "cannot read 'data' of undefined"
  // inside a helper rather than anywhere near the wrong assumption.
  const entries = (await listed.json()) as { data: Record<string, unknown> }[];
  const values = dataOf(entries[0]!);
  expect(typeof values[attachment.id], "the value is plain text now").toBe("string");
  expect(String(values[attachment.id])).toContain("photo.png");
});
