import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * Parity harness for `renderDocTemplate`, written against the engine as it
 * is BEFORE the M44 Phase 2 `DocumentRendererPlugin` conversion — run once
 * here (on the unmodified engine) and again unchanged after the refactor.
 * Nothing in `docTemplates.ts`'s render path had a test beyond
 * `bulk-doc.spec.ts`'s single field-substitution case, so this is the first
 * time `{{#each}}`, an unknown field id, a missing sub-template, a missing
 * record, or per-kind HTML (barcode, color, checkbox) has been asserted.
 */
async function renderSingle(
  api: Parameters<typeof createField>[0],
  workspaceId: string,
  appId: string,
  entryId: string,
  templateId: string,
): Promise<string> {
  const response = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/document/${templateId}`,
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.text();
}

async function makeTemplate(
  api: Parameters<typeof createField>[0],
  workspaceId: string,
  appId: string,
  typeId: string,
  body: string,
): Promise<string> {
  const response = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates`,
    { data: { typeId, name: "T", body } },
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}

test("substitutes a field tag with its value", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const templateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    tableId,
    `<p>Hello {{${name.id}}}</p>`,
  );
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;
  const html = await renderSingle(api, workspaceId, appId, entryId, templateId);
  expect(html).toContain("Hello Ada");
});

test("leaves an unknown field tag verbatim rather than blanking it", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const templateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    tableId,
    "<p>{{fld_doesnotexist12345}}</p>",
  );
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  const entryId = ((await created.json()) as { id: string }).id;
  const html = await renderSingle(api, workspaceId, appId, entryId, templateId);
  expect(html).toContain("{{fld_doesnotexist12345}}");
});

test("a field with no value renders to nothing, not the literal tag", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const templateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    tableId,
    `<p>[{{${name.id}}}]</p>`,
  );
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  const entryId = ((await created.json()) as { id: string }).id;
  const html = await renderSingle(api, workspaceId, appId, entryId, templateId);
  expect(html).toContain("<p>[]</p>");
});

test("renders a barcode field as an inline SVG", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const code = await createField(api, workspaceId, appId, tableId, "barcode", "Code");
  const templateId = await makeTemplate(api, workspaceId, appId, tableId, `{{${code.id}}}`);
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [code.id]: "ABC123" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;
  const html = await renderSingle(api, workspaceId, appId, entryId, templateId);
  expect(html).toContain("<svg");
});

test("renders a checkbox field as a check/blank glyph", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const done = await createField(api, workspaceId, appId, tableId, "checkbox", "Done");
  const templateId = await makeTemplate(api, workspaceId, appId, tableId, `{{${done.id}}}`);
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [done.id]: true } },
  });
  const entryId = ((await created.json()) as { id: string }).id;
  const html = await renderSingle(api, workspaceId, appId, entryId, templateId);
  expect(html).toContain("☑");
});

test("renders a url field as an anchor", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const site = await createField(api, workspaceId, appId, tableId, "url", "Site");
  const templateId = await makeTemplate(api, workspaceId, appId, tableId, `{{${site.id}}}`);
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [site.id]: "https://example.com" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;
  const html = await renderSingle(api, workspaceId, appId, entryId, templateId);
  expect(html).toContain('<a href="https://example.com">https://example.com</a>');
});

test("{{#each}} over a sub-table renders every child record", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const lines = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { parentId: tableId, kind: "object", name: "Lines" },
  });
  const linesId = ((await lines.json()) as { id: string }).id;
  const item = await createField(api, workspaceId, appId, linesId, "text", "Item");

  const lineTemplateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    linesId,
    `<li>{{${item.id}}}</li>`,
  );
  const mainTemplateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    tableId,
    `<ul>{{#each:${linesId}:${lineTemplateId}}}</ul>`,
  );

  const parent = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  const parentId = ((await parent.json()) as { id: string }).id;
  for (const value of ["Bolt", "Nut"]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: linesId, parentId, data: { [item.id]: value } },
    });
  }

  const html = await renderSingle(api, workspaceId, appId, parentId, mainTemplateId);
  expect(html).toContain("<li>Bolt</li>");
  expect(html).toContain("<li>Nut</li>");
});

test("{{#each}} over a relation field renders every referenced record", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const owners = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "object", name: "Owners" },
  });
  const ownersId = ((await owners.json()) as { id: string }).id;
  const ownerName = await createField(api, workspaceId, appId, ownersId, "text", "Name");
  const ownerField = await createField(api, workspaceId, appId, tableId, "multiselect", "Owners", {
    targetTypeId: ownersId,
  });

  const ownerTemplateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    ownersId,
    `<li>{{${ownerName.id}}}</li>`,
  );
  const mainTemplateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    tableId,
    `<ul>{{#each:${ownerField.id}:${ownerTemplateId}}}</ul>`,
  );

  const ownerIds: string[] = [];
  for (const value of ["Ada", "Grace"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: ownersId, data: { [ownerName.id]: value } },
    });
    ownerIds.push(((await created.json()) as { id: string }).id);
  }
  const main = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [ownerField.id]: ownerIds } },
  });
  const mainId = ((await main.json()) as { id: string }).id;

  const html = await renderSingle(api, workspaceId, appId, mainId, mainTemplateId);
  expect(html).toContain("<li>Ada</li>");
  expect(html).toContain("<li>Grace</li>");
});

test("{{#each}} naming a template that no longer exists renders an inline comment, not an error", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const lines = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { parentId: tableId, kind: "object", name: "Lines" },
  });
  const linesId = ((await lines.json()) as { id: string }).id;
  // Well-formed (matches ENTITY_ID_PATTERN) but not a real row — the each-tag
  // regex only recognises id-shaped references, so a malformed one wouldn't
  // even reach the "not found" branch this test means to exercise.
  const missingTemplateId = `tpl_${"0".repeat(26)}`;
  const mainTemplateId = await makeTemplate(
    api,
    workspaceId,
    appId,
    tableId,
    `<div>{{#each:${linesId}:${missingTemplateId}}}</div>`,
  );
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  const entryId = ((await created.json()) as { id: string }).id;
  const html = await renderSingle(api, workspaceId, appId, entryId, mainTemplateId);
  expect(html).toContain("template not found");
});

test("rendering a record that does not exist returns a whole-page comment, not a 500", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const templateId = await makeTemplate(api, workspaceId, appId, tableId, "<p>x</p>");
  const html = await renderSingle(
    api,
    workspaceId,
    appId,
    "ent_doesnotexist000000000000",
    templateId,
  );
  expect(html).toContain("record not found");
});

/**
 * MAX_DEPTH = 3. A self-referencing relation field (rather than nested
 * sub-tables, which parent/child type validation would complicate building
 * a deep chain of) is the simplest way to construct a template that
 * recurses into itself indefinitely — the cap must stop it regardless.
 */
test("nested {{#each}} beyond the depth cap stops rather than recursing forever", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const next = await createField(api, workspaceId, appId, tableId, "multiselect", "Next", {
    targetTypeId: tableId,
  });

  const created = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates`,
    { data: { typeId: tableId, name: "Self", body: "" } },
  );
  const selfTemplateId = ((await created.json()) as { id: string }).id;
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${selfTemplateId}`,
    { data: { body: `<r>{{#each:${next.id}:${selfTemplateId}}}</r>` } },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();

  // A chain of 6 records, each pointing to the next — deeper than MAX_DEPTH (3).
  let tailId: string | null = null;
  for (let i = 0; i < 6; i++) {
    const record = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: tailId ? { [next.id]: [tailId] } : {} },
    });
    tailId = ((await record.json()) as { id: string }).id;
  }
  const headId = tailId!;

  const html = await renderSingle(api, workspaceId, appId, headId, selfTemplateId);
  expect(html).toContain("max template depth");
});
