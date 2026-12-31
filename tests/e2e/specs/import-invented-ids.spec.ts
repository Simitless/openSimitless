import { expect, test } from "@playwright/test";
import { createWorkspace, signUp } from "./helpers";

/**
 * B162 — an app definition written by hand, or by an AI, names its tables and
 * fields with whatever words its author liked, and those words turn up
 * elsewhere in it. `tr` is inside `true`, and `cot` inside "Nb cotations".
 */
test("an app imports whole when its invented ids are also words in it", async () => {
  const { api } = await signUp();
  const ws = await createWorkspace(api);
  const node = (id: string, parentId: string | null, kind: string, name: string, config = {}) => ({
    id,
    parentId,
    kind,
    name,
    config,
    sortOrder: 0,
  });
  const imported = await api.post(`/api/workspaces/${ws.id}/applications/import`, {
    data: {
      version: 1,
      name: "Tenders",
      types: [
        node("tr", null, "object", "Trips"),
        node("text", "tr", "text", "text", { required: true }),
        node("ao", null, "object", "Tenders"),
        node("n", "ao", "calculation", "Nb cotations", {
          formula: 'counta(backlinks("rel", "go"))',
        }),
        node("cot", null, "object", "Quotes"),
        node("rel", "cot", "objectselect", "Tender", { targetTypeId: "ao" }),
        node("go", "cot", "number", "go"),
      ],
      perspectives: [
        {
          id: "kanban",
          typeId: "cot",
          name: "kanban",
          viewKind: "kanban",
          config: { groupByFieldId: "rel" },
          isDefault: true,
          isShared: true,
          sortOrder: 0,
        },
      ],
    },
  });
  expect(imported.status(), await imported.text()).toBe(201);
  const app = (await imported.json()) as { id: string };
  const types = (await (
    await api.get(`/api/workspaces/${ws.id}/applications/${app.id}/types`)
  ).json()) as { id: string; name: string; kind: string; config: Record<string, unknown> }[];
  const named = (name: string) => types.find((one) => one.name === name)!;
  expect(types.map((one) => one.name).sort()).toEqual(
    ["Nb cotations", "Quotes", "Tender", "Tenders", "Trips", "go", "text"].sort(),
  );
  expect(named("text")).toMatchObject({ kind: "text", config: { required: true } });
  expect(named("Tender").config.targetTypeId).toBe(named("Tenders").id);
  const formula = JSON.stringify(named("Nb cotations").config);
  expect(formula).toContain(named("Tender").id);
  expect(formula).toContain(named("go").id);

  const views = (await (
    await api.get(
      `/api/workspaces/${ws.id}/applications/${app.id}/perspectives?typeId=${named("Quotes").id}`,
    )
  ).json()) as { name: string; viewKind: string; config: Record<string, unknown> }[];
  expect(views).toHaveLength(1);
  expect(views[0]).toMatchObject({
    name: "kanban",
    viewKind: "kanban",
    config: { groupByFieldId: named("Tender").id },
  });
});
