import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * Aggregate rules — the invariant a GROUP of children must satisfy, guarded
 * by a condition on the parent. The double-entry story, walked end to end:
 * free while drafting, checked at the moment of posting, protected ever
 * after — against edits, deletes, bulk edits and automations alike.
 */

/** A journal: entries (Status draft/posted) over lines (Debit, Credit). */
async function journalApp() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const status = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Status", {
    options: ["draft", "posted"],
  });
  const lines = await createField(api, workspaceId, appId, tableId, "object", "Lines");
  const debit = await createField(api, workspaceId, appId, lines.id, "number", "Debit");
  const credit = await createField(api, workspaceId, appId, lines.id, "number", "Credit");

  const saved = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${lines.id}`,
    {
      data: {
        config: {
          childAggregates: [
            {
              id: "balanced",
              name: "Balanced",
              sumFieldId: debit.id,
              op: "eq",
              against: { kind: "sum", fieldId: credit.id },
              when: {
                match: "all",
                conditions: [{ fieldId: status.id, op: "eq", value: "posted" }],
              },
            },
          ],
        },
      },
    },
  );
  expect(saved.ok(), await saved.text()).toBeTruthy();
  return { ...app, status, lines, debit, credit };
}

const addLine = (
  app: Awaited<ReturnType<typeof journalApp>>,
  parentId: string,
  amounts: { debit?: number; credit?: number },
) =>
  app.api.post(entryPath(app.workspaceId, app.appId), {
    data: {
      typeId: app.lines.id,
      parentId,
      data: { [app.debit.id]: amounts.debit ?? 0, [app.credit.id]: amounts.credit ?? 0 },
    },
  });

test("drafting is free; posting is the moment of truth, and the refusal names the sums", async () => {
  const app = await journalApp();
  const { api, workspaceId, appId, tableId, status } = app;

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [status.id]: "draft" } },
  });
  expect(entry.ok(), await entry.text()).toBeTruthy();
  const { id: entryId } = (await entry.json()) as { id: string };

  // Unbalanced lines land freely while the parent is a draft.
  expect((await addLine(app, entryId, { debit: 1200 })).ok()).toBeTruthy();
  expect((await addLine(app, entryId, { credit: 1100 })).ok()).toBeTruthy();

  // Posting the unbalanced entry is refused, with both sums in the message.
  const refused = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [status.id]: "posted" } },
  });
  expect(refused.status()).toBe(422);
  const text = await refused.text();
  expect(text).toContain("Balanced");
  expect(text).toContain("1200");
  expect(text).toContain("1100");

  // Balance it, and the same transition goes through.
  expect((await addLine(app, entryId, { credit: 100 })).ok()).toBeTruthy();
  const posted = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [status.id]: "posted" } },
  });
  expect(posted.ok(), await posted.text()).toBeTruthy();
});

test("a posted group is protected: line edits and deletes that unbalance it are refused", async () => {
  const app = await journalApp();
  const { api, workspaceId, appId, tableId, status, lines, debit } = app;

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [status.id]: "draft" } },
  });
  const { id: entryId } = (await entry.json()) as { id: string };
  const lineA = await addLine(app, entryId, { debit: 500 });
  const { id: lineAId } = (await lineA.json()) as { id: string };
  await addLine(app, entryId, { credit: 500 });
  const posted = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [status.id]: "posted" } },
  });
  expect(posted.ok(), await posted.text()).toBeTruthy();

  // Rewriting an amount under a posted parent must keep the balance.
  const skewed = await api.patch(oneEntryPath(workspaceId, appId, lines.id, lineAId), {
    data: { data: { [debit.id]: 501 } },
  });
  expect(skewed.status()).toBe(422);
  expect(await skewed.text()).toContain("Balanced");

  // Deleting one side unbalances too.
  const removed = await api.delete(oneEntryPath(workspaceId, appId, lines.id, lineAId));
  expect(removed.status()).toBe(422);

  // An edit that PRESERVES the balance is not the rule's business.
  const neutral = await api.patch(oneEntryPath(workspaceId, appId, lines.id, lineAId), {
    data: { data: { [debit.id]: 500 } },
  });
  expect(neutral.ok(), await neutral.text()).toBeTruthy();

  // Back in draft, the same skew is free again — the guard is the parent's state.
  const reopened = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [status.id]: "draft" } },
  });
  expect(reopened.ok(), await reopened.text()).toBeTruthy();
  const nowFine = await api.patch(oneEntryPath(workspaceId, appId, lines.id, lineAId), {
    data: { data: { [debit.id]: 501 } },
  });
  expect(nowFine.ok(), await nowFine.text()).toBeTruthy();
});

test("an unguarded ceiling binds every write: payments must not exceed the invoice total", async () => {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const total = await createField(api, workspaceId, appId, tableId, "number", "Total");
  const payments = await createField(api, workspaceId, appId, tableId, "object", "Payments");
  const amount = await createField(api, workspaceId, appId, payments.id, "number", "Amount");

  const saved = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${payments.id}`,
    {
      data: {
        config: {
          childAggregates: [
            {
              id: "not-overpaid",
              sumFieldId: amount.id,
              op: "lte",
              against: { kind: "parentField", fieldId: total.id },
              message: "paid more than the invoice total",
            },
          ],
        },
      },
    },
  );
  expect(saved.ok(), await saved.text()).toBeTruthy();

  const invoice = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [total.id]: 100 } },
  });
  const { id: invoiceId } = (await invoice.json()) as { id: string };

  const pay = (value: number) =>
    api.post(entryPath(workspaceId, appId), {
      data: { typeId: payments.id, parentId: invoiceId, data: { [amount.id]: value } },
    });

  expect((await pay(60)).ok()).toBeTruthy();
  expect((await pay(40)).ok()).toBeTruthy();
  const over = await pay(0.01);
  expect(over.status()).toBe(422);
  expect(await over.text()).toContain("paid more than the invoice total");

  // Lowering the total under what is already paid is refused as a parent write.
  const shrunk = await api.patch(oneEntryPath(workspaceId, appId, tableId, invoiceId), {
    data: { data: { [total.id]: 50 } },
  });
  expect(shrunk.status()).toBe(422);
});

test("a workflow that would unbalance a posted group is refused like any other writer", async () => {
  const app = await journalApp();
  const { api, workspaceId, appId, tableId, status, lines, debit } = app;

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [status.id]: "draft" } },
  });
  const { id: entryId } = (await entry.json()) as { id: string };
  await addLine(app, entryId, { debit: 10 });
  await addLine(app, entryId, { credit: 10 });
  await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [status.id]: "posted" } },
  });

  // A manual workflow rewriting a line's Debit on update of that line.
  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Skew a posted line",
        trigger: { kind: "manual", typeId: lines.id },
        actions: [{ kind: "updateEntry", config: { data: { [debit.id]: 999 } } }],
        enabled: true,
      },
    },
  );
  expect(workflow.ok(), await workflow.text()).toBeTruthy();
  const { id: workflowId } = (await workflow.json()) as { id: string };

  // Two lines exist; aim the workflow at the DEBIT one specifically.
  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${lines.id}&parentId=${entryId}`)
  ).json()) as { id: string; data: Record<string, { value: unknown }> }[];
  const line = rows.find((row) => row.data[debit.id]?.value === 10);
  expect(line, "the debit line is listed").toBeTruthy();

  const run = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}/run`,
    { data: { entryId: line?.id, typeId: lines.id } },
  );
  expect(run.ok(), await run.text()).toBeTruthy();

  // The engine skips the write (and says so in its own log); the record is
  // the proof — a workflow is not a side door around the invariant.
  const after = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${lines.id}&parentId=${entryId}`)
  ).json()) as { id: string; data: Record<string, { value: unknown }> }[];
  const lineAfter = after.find((row) => row.id === line?.id);
  expect(lineAfter?.data[debit.id]?.value).toBe(10);
});
