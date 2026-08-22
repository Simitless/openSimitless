import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, proveStepUp } from "./helpers";

/** B18 — bulk document render: many records through one template, one page. */

test("renders each selected record, separated by page breaks", async () => {
  const { api, password, workspaceId, appId, tableId } = await freshApp();
  // B57: a bulk print is behind the step-up gate, and the empty-selection 400
  // this asserts at the end has to be the route's answer, not the gate's.
  await proveStepUp(api, password);
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const template = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates`,
    { data: { typeId: tableId, name: "Badge", body: `<h1>{{${name.id}}}</h1>` } },
  );
  expect(template.ok(), await template.text()).toBeTruthy();
  const templateId = ((await template.json()) as { id: string }).id;

  const ids: string[] = [];
  for (const value of ["Ada", "Grace"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: value } },
    });
    ids.push(((await created.json()) as { id: string }).id);
  }

  const bulk = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${templateId}/bulk?entryIds=${ids.join(",")}`,
  );
  expect(bulk.ok(), await bulk.text()).toBeTruthy();
  const html = await bulk.text();
  expect(html).toContain("Ada");
  expect(html).toContain("Grace");
  expect(html.match(/break-after: page/g)?.length, "one section per record").toBe(2);

  const empty = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${templateId}/bulk`,
  );
  expect(empty.status()).toBe(400);
});
