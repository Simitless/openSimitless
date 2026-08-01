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
