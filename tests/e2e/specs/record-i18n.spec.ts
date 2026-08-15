import { expect, test } from "@playwright/test";
import {
  addMember,
  createField,
  dataOf,
  entryPath,
  freshApp,
  i18nOf,
  oneEntryPath,
} from "./helpers";

/**
 * M58 per-record multilingual content (legacy i18n.<lang>.<field>): data
 * holds the default language, translations live beside it, public pages
 * resolve ?lang= with fallback to the default.
 */

async function setup() {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // Declare the app's content languages.
  const configured = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { contentLangs: ["fr"] } },
  });
  expect(configured.ok(), await configured.text()).toBeTruthy();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name", {
    i18n: true,
  });
  const price = await createField(api, workspaceId, appId, tableId, "number", "Price");
  return { api, workspaceId, appId, tableId, name: name.id, price: price.id };
}

test("translations store, patch and clear beside the default data", async () => {
  const { api, workspaceId, appId, tableId, name, price } = await setup();

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [name]: "Chair", [price]: 12 },
      i18n: { fr: { [name]: "Chaise" } },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;

  const fetched = await api.get(oneEntryPath(workspaceId, appId, tableId, entryId));
  const body = (await fetched.json()) as {
    entry: { data: Record<string, unknown>; i18n: Record<string, Record<string, unknown>> };
  };
  expect(dataOf(body.entry)[name], "data keeps the default language").toBe("Chair");
  expect(i18nOf(body.entry, "fr")[name]).toBe("Chaise");

  // Translation-only patch: no data echo needed.
  const patched = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { i18n: { fr: { [name]: "Chaise en bois" } } },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();
  const afterPatch = (await patched.json()) as {
    data: Record<string, unknown>;
    i18n: Record<string, Record<string, unknown>>;
  };
  expect(dataOf(afterPatch)[name], "default untouched by a translation patch").toBe("Chair");
  expect(i18nOf(afterPatch, "fr")[name]).toBe("Chaise en bois");

  // Null clears the translation; the empty language disappears.
  const cleared = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { i18n: { fr: { [name]: null } } },
  });
  const afterClear = (await cleared.json()) as { i18n: Record<string, unknown> };
  expect(afterClear.i18n).toEqual({});
});

test("refusals: undeclared language, untranslatable field", async () => {
  const { api, workspaceId, appId, tableId, name, price } = await setup();
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name]: "Chair" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;

  const badLang = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { i18n: { de: { [name]: "Stuhl" } } },
  });
  expect(badLang.status(), "de is not a declared content language").toBe(422);

  const badField = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { i18n: { fr: { [price]: 13 } } },
  });
  expect(badField.status(), "price is not translatable").toBe(422);
});

test("public open page resolves ?lang= with fallback to the default", async () => {
  const { api, workspaceId, appId, tableId, name, price } = await setup();
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true },
  });

  await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [name]: "Chair", [price]: 12 },
      i18n: { fr: { [name]: "Chaise" } },
    },
  });
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name]: "Table", [price]: 30 } }, // no translation
  });

  const french = await api.get(
    `/api/open/${workspaceId}/${appId}/entries?typeId=${tableId}&lang=fr`,
  );
  expect(french.ok(), await french.text()).toBeTruthy();
  const rows = ((await french.json()) as { entries: { data: Record<string, unknown> }[] }).entries;
  const names = rows.map((row) => dataOf(row)[name]).sort();
  expect(names, "translated where available, default elsewhere").toEqual(["Chaise", "Table"]);

  const plain = await api.get(`/api/open/${workspaceId}/${appId}/entries?typeId=${tableId}`);
  const plainNames = (
    (await plain.json()) as { entries: { data: Record<string, unknown> }[] }
  ).entries
    .map((row) => dataOf(row)[name])
    .sort();
  expect(plainNames, "no lang param = default language").toEqual(["Chair", "Table"]);
});

/**
 * M58 P2 — search knows the translations. The vector was generated from
 * `data` alone, so "Chaise" found nothing even though the record's French
 * title said exactly that. Three surfaces read the same column and all
 * three must agree: ⌘K's global search, the in-table q, and the ACL rule
 * that a hidden field's translation is not a searchable side channel.
 */
test("a record is findable by a word that exists only in its translation", async () => {
  const { api, workspaceId, appId, tableId, name } = await setup();
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [name]: "Chair" },
      i18n: { fr: { [name]: "Chaise" } },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;

  // ⌘K: "chaise" appears nowhere in `data`, only in the French translation.
  const global = await api.get("/api/search?q=chaise");
  expect(global.ok(), await global.text()).toBeTruthy();
  const hits = ((await global.json()) as { hits: { kind: string; entryId?: string }[] }).hits;
  expect(
    hits.find((hit) => hit.entryId === entryId),
    "global search should find the record by its translation",
  ).toBeTruthy();

  // The in-table q — the indexed branch of the same column.
  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}&q=chaise`);
  expect(list.ok(), await list.text()).toBeTruthy();
  const rows = (await list.json()) as { id: string }[];
  expect(rows.some((row) => row.id === entryId)).toBe(true);
});

test("a hidden field's translation is not a search oracle", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { contentLangs: ["fr"] } },
  });
  // One admin-only field, one open field — so the member's degraded q path
  // (per-readable-field matching) is the code that runs, not the indexed one.
  const secret = await createField(api, workspaceId, appId, tableId, "text", "Internal", {
    i18n: true,
    acl: { read: "admin" },
  });
  const open = await createField(api, workspaceId, appId, tableId, "text", "Public", {
    i18n: true,
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [secret.id]: "meeting", [open.id]: "hello" },
      i18n: { fr: { [secret.id]: "réunion", [open.id]: "bonjour" } },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;
  const member = await addMember(api, workspaceId, "member");

  // The hidden field's translation matches for an admin…
  const admin = await api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&q=${encodeURIComponent("réunion")}`,
  );
  expect(((await admin.json()) as { id: string }[]).some((row) => row.id === entryId)).toBe(true);

  // …and is invisible to the member, in the table and in ⌘K alike — a
  // search that answered would confirm the hidden value's existence.
  const inTable = await member.api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&q=${encodeURIComponent("réunion")}`,
  );
  expect(((await inTable.json()) as { id: string }[]).length).toBe(0);
  const global = await member.api.get(`/api/search?q=${encodeURIComponent("réunion")}`);
  const hits = ((await global.json()) as { hits: { entryId?: string }[] }).hits;
  expect(hits.find((hit) => hit.entryId === entryId)).toBeUndefined();

  // The member's READABLE translation still matches — the degraded path
  // must lose the hidden field only, not translated search wholesale.
  const readable = await member.api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&q=bonjour`,
  );
  expect(((await readable.json()) as { id: string }[]).some((row) => row.id === entryId)).toBe(
    true,
  );
});

test("field ACL hides translations exactly like data", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { contentLangs: ["fr"] } },
  });
  const secret = await createField(api, workspaceId, appId, tableId, "text", "Internal note", {
    i18n: true,
    acl: { read: "admin" },
  });

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [secret.id]: "internal" },
      i18n: { fr: { [secret.id]: "interne" } },
    },
  });
  const entryId = ((await created.json()) as { id: string }).id;

  const member = await addMember(api, workspaceId, "member");
  const fetched = await member.api.get(oneEntryPath(workspaceId, appId, tableId, entryId));
  const body = (await fetched.json()) as {
    entry: { data: Record<string, unknown>; i18n: Record<string, Record<string, unknown>> };
  };
  expect(dataOf(body.entry)[secret.id], "data scrubbed for members").toBeUndefined();
  expect(i18nOf(body.entry, "fr")[secret.id], "translations scrubbed the same way").toBeUndefined();
});
