import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * A field ACL is checked on the way out of a *read*. The create and update
 * responses echo the record back, and they were assembled by hand at a
 * different call site from the list and detail responses — with the scrub step
 * missing.
 *
 * So the question this spec settles is whether a member who writes a record
 * gets back a value they are not allowed to read. `authorization.spec.ts`
 * covers the read paths and the exports; nothing covered the write echo.
 */
test("the create and update responses honour the field ACL", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(owner, workspaceId, appId, tableId, "text", "Title");
  // Admin-only, and given a default so it has a value the writer never sent.
  await createField(owner, workspaceId, appId, tableId, "text", "Salary", {
    acl: { read: "admin" },
    defaultValue: "TOP-SECRET",
  });

  const member = await addMember(owner, workspaceId, "member");

  const created = await member.api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Visible" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entry = (await created.json()) as { id: string };
  expect(
    JSON.stringify(entry),
    "the create response must not echo a field the writer cannot read",
  ).not.toContain("TOP-SECRET");

  const updated = await member.api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [title.id]: "Changed" } },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
  expect(
    await updated.text(),
    "the update response must not echo a field the writer cannot read",
  ).not.toContain("TOP-SECRET");

  // And the value really is there — otherwise the assertions above pass for
  // the wrong reason.
  const asOwner = await owner.get(oneEntryPath(workspaceId, appId, tableId, entry.id));
  expect(await asOwner.text(), "the admin must still see it").toContain("TOP-SECRET");
});
