import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * A field ACL has to hold against arithmetic.
 *
 * `acl.read` names the *minimum role* that may read a column, and the roles run
 * viewer → member → admin → owner. So `read: "owner"` is a real and deliberate
 * configuration: a salary or a note the owner keeps from their own admins.
 *
 * Authoring a formula, though, is gated on `schema.edit`, which is an admin
 * capability. That leaves a gap with a name: an admin cannot *read* such a
 * field, but can write a calculation that returns it, and read the answer. If
 * that works, `read: "owner"` protects nothing from precisely the people it
 * exists to be protected from, and the formula-trace endpoint — which
 * deliberately skips ACL scrubbing "because schema editors are admins" — hands
 * it over even more directly.
 */
test("an admin cannot read an owner-only field through a formula", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();

  // A field the owner keeps to themselves.
  const salary = await createField(owner, workspaceId, appId, tableId, "number", "Salary");
  const restricted = await owner.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${salary.id}`,
    { data: { config: { acl: { read: "owner" } } } },
  );
  expect(restricted.ok(), await restricted.text()).toBeTruthy();

  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [salary.id]: 123456 } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const admin = await addMember(owner, workspaceId, "admin");

  // Baseline: the ACL does its job on the plain read.
  const direct = await admin.api.get(oneEntryPath(workspaceId, appId, tableId, entryId));
  expect(direct.ok(), await direct.text()).toBeTruthy();
  const directData = (await direct.json()) as { entry: { data: Record<string, unknown> } };
  expect(
    JSON.stringify(directData.entry.data),
    "the admin can already read the field directly — the ACL is not applying at all",
  ).not.toContain("123456");

  // Now the interesting way round: an admin may edit the schema, so they may
  // author a calculation. Point it straight at the field they cannot read.
  const echo = await admin.api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: {
      parentId: tableId,
      kind: "calculation",
      name: "Echo",
      config: { formula: `{{${salary.id}}}` },
    },
  });
  // If authoring is refused outright that is a perfectly good defence.
  if (echo.ok()) {
    const { id: echoId } = (await echo.json()) as { id: string };
    // Recompute by touching the record, then read it back as the admin.
    await owner.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
      data: { data: {} },
    });
    const after = await admin.api.get(oneEntryPath(workspaceId, appId, tableId, entryId));
    const afterData = (await after.json()) as { entry: { data: Record<string, unknown> } };
    expect(
      JSON.stringify(afterData.entry.data[echoId] ?? null),
      "a formula handed the admin a value the field ACL denies them",
    ).not.toContain("123456");
  }

  // And the authoring tool that reads entry data without ACL scrubbing.
  const trace = await admin.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/formula-trace`,
    { data: { formula: `{{${salary.id}}}`, entryId } },
  );
  if (trace.ok()) {
    expect(
      await trace.text(),
      "formula-trace handed the admin a value the field ACL denies them",
    ).not.toContain("123456");
  }
});

/**
 * The other direction, which matters just as much: inheriting a restriction
 * must not mean inventing one. A calculation over ordinary columns stays as
 * readable as those columns are, for everybody who can read them.
 */
test("an ordinary calculation stays readable", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const price = await createField(owner, workspaceId, appId, tableId, "number", "Price");
  const doubled = await owner.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: {
      parentId: tableId,
      kind: "calculation",
      name: "Doubled",
      config: { formula: `{{${price.id}}} * 2` },
    },
  });
  expect(doubled.ok(), await doubled.text()).toBeTruthy();
  const { id: doubledId } = (await doubled.json()) as { id: string };

  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [price.id]: 21 } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const member = await addMember(owner, workspaceId, "member");
  const read = await member.api.get(oneEntryPath(workspaceId, appId, tableId, entryId));
  const body = (await read.json()) as { entry: { data: Record<string, unknown> } };
  expect(
    JSON.stringify(body.entry.data[doubledId] ?? null),
    "a calculation over unrestricted fields was hidden — the inheritance is over-reaching",
  ).toContain("42");
});
