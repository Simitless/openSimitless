import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp, proveStepUp } from "./helpers";

/**
 * The rest of the sweep the stats endpoint started.
 *
 * `stats-acl.spec.ts` closed the aggregation surface. Two more read records
 * without resolving `entryReadAccess`, and one of them is worse than any
 * aggregate: a **document template renders the whole record**, every field,
 * into printable HTML — not a summary of a hidden column but its value, in a
 * page anyone with app access could print. The bulk route does it 200 records
 * at a time.
 *
 * "Ask your data" is the other. It scrubs field ACL already, so what is
 * missing there is the type ACL (a member may not read this table at all) and
 * row-level security (the latest 100 records go to the model whether or not
 * this member may see anybody's rows but their own — and the model then
 * summarises them back in prose, which is a more efficient exfiltration route
 * than the API it is standing in front of).
 *
 * Every test below failed before the fix.
 */

const SECRET = 987654;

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

test("a rendered document does not print a field the reader may not read", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const salary = await createField(owner, workspaceId, appId, tableId, "number", "Salary");
  const name = await createField(owner, workspaceId, appId, tableId, "text", "Name");
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${salary.id}`, {
    data: { config: { acl: { read: "owner" } } },
  });
  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [salary.id]: SECRET, [name.id]: "Ada" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const templateId = await makeTemplate(
    owner,
    workspaceId,
    appId,
    tableId,
    `<p>{{${name.id}}} earns {{${salary.id}}}</p>`,
  );

  // The owner sees their own field, which is what makes the next assertion
  // about the ACL rather than about the template being broken.
  const asOwner = await owner.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/document/${templateId}`,
  );
  expect(await asOwner.text()).toContain(String(SECRET));

  const admin = await addMember(owner, workspaceId, "admin");
  const asAdmin = await admin.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/document/${templateId}`,
  );
  const html = asAdmin.ok() ? await asAdmin.text() : "";
  expect(html, "a document printed a field the ACL denies").not.toContain(String(SECRET));
  // The rest of the document still renders: this is a scrub, not a refusal.
  if (asAdmin.ok()) expect(html).toContain("Ada");

  // And the bulk route, which is the same leak 200 records at a time.
  // B57: prove first, or the step-up 403 would make `bulk.ok()` false and
  // this assertion would pass on an empty string — green, and testing nothing.
  await proveStepUp(admin.api, admin.password);
  const bulk = await admin.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${templateId}/bulk?entryIds=${entryId}`,
  );
  expect(
    bulk.ok() ? await bulk.text() : "",
    "bulk print leaked a field the ACL denies",
  ).not.toContain(String(SECRET));
});

test("a document over a table the reader may not read is refused", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(owner, workspaceId, appId, tableId, "text", "Name");
  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  const { id: entryId } = (await created.json()) as { id: string };
  const templateId = await makeTemplate(
    owner,
    workspaceId,
    appId,
    tableId,
    `<p>{{${name.id}}}</p>`,
  );
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: { config: { acl: { read: "admin" } } },
  });

  const member = await addMember(owner, workspaceId, "member");
  const rendered = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/document/${templateId}`,
  );
  expect(rendered.status(), "a member printed a record of a table they may not read").toBe(403);
});

test("a document of somebody else's record is refused under row-level security", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(owner, workspaceId, appId, tableId, "text", "Name");
  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  const { id: entryId } = (await created.json()) as { id: string };
  const templateId = await makeTemplate(
    owner,
    workspaceId,
    appId,
    tableId,
    `<p>{{${name.id}}}</p>`,
  );
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: { config: { rowLevel: { read: true } } },
  });

  const member = await addMember(owner, workspaceId, "member");
  const rendered = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/document/${templateId}`,
  );
  expect(
    rendered.ok() ? await rendered.text() : "",
    "row-level security did not reach the document renderer",
  ).not.toContain("Ada");
});

test("ask-your-data refuses a table the member may not read", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(owner, workspaceId, appId, tableId, "text", "Name");
  await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: { config: { acl: { read: "admin" } } },
  });

  const member = await addMember(owner, workspaceId, "member");
  const asked = await member.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/ai/ask`,
    { data: { typeId: tableId, question: "how many records are there?" } },
  );
  // 403 before anything else: the refusal must not depend on whether an AI
  // provider is configured in this environment, or it would pass here for
  // the wrong reason.
  expect(asked.status(), "a member asked questions about a table they may not read").toBe(403);
});
