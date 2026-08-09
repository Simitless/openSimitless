import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, oneEntryPath, selectWhenReady } from "./helpers";

/**
 * valFilt — a rule about the *record*, enforced wherever a record is written.
 *
 * A field's config could always say "this must be an email"; nothing could say
 * "if Status is Closed, Closed Date must not be empty". These cases pin the
 * three claims that make the feature worth having: the rule refuses the write,
 * it refuses it on paths that are not the main API route, and it means exactly
 * what the same filter means in a view.
 */

const rule = (
  id: string,
  when: unknown,
  must: unknown,
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({ id, when, must, ...extra });

const all = (...conditions: unknown[]) => ({ match: "all", conditions });

test("a rule refuses the records it names and lets the others through", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const status = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Status", {
    options: ["open", "closed"],
  });
  const closedAt = await createField(api, workspaceId, appId, tableId, "datetime", "Closed on");

  const saved = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    {
      data: {
        config: {
          constraints: [
            rule(
              "r1",
              all({ fieldId: status.id, op: "eq", value: "closed" }),
              all({ fieldId: closedAt.id, op: "notEmpty" }),
              { name: "Closed records are dated" },
            ),
          ],
        },
      },
    },
  );
  expect(saved.ok(), await saved.text()).toBeTruthy();

  // Outside the rule's reach: no closing date needed.
  const open = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [status.id]: "open" } },
  });
  expect(open.ok(), await open.text()).toBeTruthy();

  // Inside it, and breaking it.
  const refused = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [status.id]: "closed" } },
  });
  expect(refused.status()).toBe(422);
  expect(await refused.text()).toContain("Closed records are dated");

  // Inside it, and satisfying it.
  const accepted = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [status.id]: "closed", [closedAt.id]: "2026-08-04T12:00:00.000Z" },
    },
  });
  expect(accepted.ok(), await accepted.text()).toBeTruthy();

  // An UPDATE that breaks the rule is refused too — the rule is about the
  // whole record, so clearing the date on a closed one has to fail even
  // though the write never mentions Status.
  const { id } = (await accepted.json()) as { id: string };
  const broken = await api.patch(oneEntryPath(workspaceId, appId, tableId, id), {
    data: { data: { [closedAt.id]: "" } },
  });
  expect(broken.status()).toBe(422);
});

test("the same rule refuses an import row, not only a form submission", async () => {
  // The point of threading the rules through `validateEntryData` rather than
  // the one route: a rule enforced by the form and not by the import is a rule
  // a spreadsheet walks straight past.
  const { api, workspaceId, appId, tableId } = await freshApp();
  const priority = await createField(api, workspaceId, appId, tableId, "number", "Priority");

  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: {
      config: {
        constraints: [
          rule(
            "r1",
            { match: "all", conditions: [] },
            all({ fieldId: priority.id, op: "gt", value: 0 }),
            {
              message: "Priority must be above zero.",
            },
          ),
        ],
      },
    },
  });

  const imported = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: {
      typeId: tableId,
      columns: [priority.id],
      rows: [["5"], ["0"]],
    },
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  const result = (await imported.json()) as {
    imported: number;
    errors: { row: number; messages: string[] }[];
  };
  expect(result.imported).toBe(1);
  expect(result.errors).toHaveLength(1);
  expect(result.errors[0]?.messages.join(" ")).toContain("Priority must be above zero.");
});

test("a rule reads a date the way a filter does", async () => {
  // The reason `filterOps.ts` exists. "Closed on the 4th" has to mean the same
  // thing to the rule and to the view written to find what it accepted —
  // including that a bare day is a whole day rather than a text prefix.
  const { api, workspaceId, appId, tableId } = await freshApp();
  const closedAt = await createField(api, workspaceId, appId, tableId, "datetime", "Closed on");

  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: {
      config: {
        constraints: [
          rule(
            "r1",
            { match: "all", conditions: [] },
            all({ fieldId: closedAt.id, op: "eq", value: "2026-08-04" }),
            {
              message: "Must have closed on the 4th.",
            },
          ),
        ],
      },
    },
  });

  // 23:30 UTC on the 4th is still the 4th, which a text comparison against
  // "2026-08-04" would have refused.
  const late = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [closedAt.id]: "2026-08-04T23:30:00.000Z" } },
  });
  expect(late.ok(), await late.text()).toBeTruthy();

  const nextDay = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [closedAt.id]: "2026-08-05T00:00:00.000Z" } },
  });
  expect(nextDay.status()).toBe(422);

  // And the view agrees about which records those are: the one the rule
  // accepted is the one the filter returns.
  const listed = await api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&filters=${encodeURIComponent(
      JSON.stringify([{ fieldId: closedAt.id, op: "eq", value: "2026-08-04" }]),
    )}`,
  );
  expect(listed.ok(), await listed.text()).toBeTruthy();
  const rows = (await listed.json()) as unknown[];
  expect(rows).toHaveLength(1);
});

test("a sub-table can cap how many records one parent has, and keep a floor", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const parentName = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const lines = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { parentId: tableId, kind: "object", name: "Lines" },
  });
  expect(lines.ok(), await lines.text()).toBeTruthy();
  const linesId = ((await lines.json()) as { id: string }).id;
  const lineLabel = await createField(api, workspaceId, appId, linesId, "text", "Label");

  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${linesId}`, {
    data: { config: { childCount: { min: 1, max: 2 } } },
  });

  const order = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [parentName.id]: "Order 1" } },
  });
  const orderId = ((await order.json()) as { id: string }).id;

  const addLine = (label: string) =>
    api.post(entryPath(workspaceId, appId), {
      data: { typeId: linesId, parentId: orderId, data: { [lineLabel.id]: label } },
    });

  const first = await addLine("one");
  expect(first.ok(), await first.text()).toBeTruthy();
  const second = await addLine("two");
  expect(second.ok(), await second.text()).toBeTruthy();
  const third = await addLine("three");
  expect(third.status()).toBe(422);
  expect(await third.text()).toContain("at most 2");

  // The floor bites on the way down, not on the way up.
  const firstId = ((await first.json()) as { id: string }).id;
  const secondId = ((await second.json()) as { id: string }).id;
  const dropOne = await api.delete(oneEntryPath(workspaceId, appId, linesId, firstId));
  expect(dropOne.ok(), await dropOne.text()).toBeTruthy();
  const dropLast = await api.delete(oneEntryPath(workspaceId, appId, linesId, secondId));
  expect(dropLast.status()).toBe(422);
  expect(await dropLast.text()).toContain("at least 1");

  // Deleting the ORDER takes its line with it: a rule about how many children
  // a parent has does not apply to a parent that is going away.
  const gone = await api.delete(oneEntryPath(workspaceId, appId, tableId, orderId));
  expect(gone.ok(), await gone.text()).toBeTruthy();
});

test("a maker writes a rule in the schema panel and the form obeys it", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Title");

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /schema/i }).click();

  const rules = page.getByTestId("record-rules");
  await expect(rules).toBeVisible();
  await rules.getByRole("button", { name: "+ record rule" }).click();
  await rules.getByPlaceholder("Rule name (shown when it refuses a record)").fill("Needs a title");
  // Leave the "if" half empty — the rule then applies to every record — and
  // require the one field to be non-empty.
  // Both groups must have rendered before `nth(1)` means the *second* one:
  // clicking too early adds the condition to whichever button existed, and
  // the operator list that follows then belongs to the wrong group.
  const addCondition = rules.getByRole("button", { name: "+ condition" });
  await expect(addCondition).toHaveCount(2);
  await addCondition.nth(1).click();
  await selectWhenReady(rules.getByRole("combobox").last(), "notEmpty");

  // Each edit saves, so the proof is a write that the rule now refuses.
  await expect
    .poll(
      async () => {
        const refused = await api.post(entryPath(workspaceId, appId), {
          data: { typeId: tableId, data: {} },
        });
        return refused.status();
      },
      { timeout: 15_000 },
    )
    .toBe(422);
  await context.close();
});
