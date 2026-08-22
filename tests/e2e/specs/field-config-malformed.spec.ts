import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, proveStepUp } from "./helpers";

/**
 * A field config is `z.record(z.string(), z.unknown())` on the wire
 * (`createTypeSchema`), so any JSON object reaches a plugin's hooks — including
 * one where a key a plugin expects to be a list is a string. Before M62 the
 * plugins read those keys without checking: `namedselect` called
 * `config.options.map(…)` and raised a TypeError straight out of `validate`,
 * which nothing on the write path catches, so the table became unwritable and
 * un-exportable — a 500 per request, reachable through the documented API by
 * a single field creation.
 *
 * `defineFieldType` parses the config before every hook, so the same request
 * now answers with a validation error naming the bad key. That is the point of
 * DESIGN-FIELD-TYPES.md §3's "the schema is a runtime object": the narrowing
 * happens once, from the declaration, rather than 41 times by hand with the
 * gaps that implies.
 */
test("a malformed field config answers, rather than crashing the write path", async () => {
  const { api, password, workspaceId, appId, tableId } = await freshApp();

  // `options` is declared as a list of strings by every select kind. The API
  // takes this config today — there is no per-kind config schema on the wire.
  const named = await createField(api, workspaceId, appId, tableId, "namedselect", "Stage", {
    options: "not-a-list",
  });

  const write = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [named.id]: "draft" } },
  });
  // 422 is the write path's field-validation answer; before, this was a 500.
  expect(write.status(), await write.text()).toBe(422);
  const body = (await write.json()) as { errors?: { message: string }[] };
  expect(JSON.stringify(body)).toContain("field configuration is invalid");

  // The export path calls `toText`, which crashed on the same config.
  await proveStepUp(api, password); // B57: exports are behind the step-up gate
  const csv = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`,
  );
  expect(csv.status(), await csv.text()).toBeLessThan(500);
});

/**
 * The mirror image, and the reason the config check is not simply "reject
 * anything unparseable": `valuesuggest` shares the `options` key but never
 * constrains its value by it. A malformed suggestion list must degrade to "no
 * suggestions", not stop every write to a field that was working.
 */
test("a kind whose value does not depend on the config keeps working", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const suggest = await createField(api, workspaceId, appId, tableId, "valuesuggest", "Notes", {
    options: "not-a-list",
  });

  const write = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [suggest.id]: "anything at all" } },
  });
  expect(write.ok(), await write.text()).toBeTruthy();
});
