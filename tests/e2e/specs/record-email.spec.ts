import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp, sentSubjects, uploadText } from "./helpers";

/**
 * B166 and B167 — one email for several records, the files that go with it,
 * and the email a workflow sends. The suite has no mail server, so what is
 * asserted is what the send answered and the subjects it logged; what reaches
 * the wire is `email-smtp`'s own test.
 */
async function invoices() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const field = (kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, tableId, kind, name, config).then(({ id }) => id);
  const mail = await field("email", "Email");
  const number = await field("text", "Number");
  const due = await field("money", "Due", { currency: "EUR" });
  const pdf = await field("file", "Document");
  const base = entryPath(workspaceId, appId);
  const add = async (data: Record<string, unknown>) => {
    const made = await api.post(base, { data: { typeId: tableId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const tag = `T${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const send = (ids: string[], over: Record<string, unknown> = {}) =>
    api.post(`${base}/email`, {
      data: {
        typeId: tableId,
        ids,
        emailFieldId: mail,
        subject: `${tag} {{count}} for {{sum ${due}}}`,
        body: `{{#each}}{{${number}}}\n{{/each}}`,
        grouped: true,
        ...over,
      },
    });
  return { ...app, mail, number, due, pdf, base, add, tag, send };
}

test("one email per address covers all its records", async () => {
  const t = await invoices();
  const ids = [
    await t.add({ [t.mail]: "ann@example.test", [t.number]: "F-1", [t.due]: 100 }),
    await t.add({ [t.mail]: "Ann@example.test", [t.number]: "F-2", [t.due]: 20.5 }),
    await t.add({ [t.mail]: "bob@example.test", [t.number]: "F-3", [t.due]: 7 }),
  ];
  expect(await (await t.send(ids)).json()).toMatchObject({ sent: 2, skipped: 0, failed: 0 });
  await expect
    .poll(async () => (await sentSubjects(t.tag)).sort())
    .toEqual([`${t.tag} 1 for 7.00 EUR`, `${t.tag} 2 for 120.50 EUR`]);

  // B168: the one message is on the timeline of each record it covered.
  for (const id of ids.slice(0, 2)) {
    const kept = await t.api.get(`${t.base}/${id}/timeline?typeId=${t.tableId}&kinds=email`);
    expect((await kept.json()).items).toMatchObject([{ message: { body: "F-1\nF-2\n" } }]);
  }

  const vague = await t.send(ids, { body: "You owe us" });
  expect(vague.status(), "it would name one record and hide the others").toBe(400);
});

test("a file that cannot be attached fails its own email and no other", async () => {
  const t = await invoices();
  const file = await uploadText(t.api, t, "invoice.txt");
  const good = await t.add({ [t.mail]: "ann@example.test", [t.pdf]: file });
  const bad = await t.add({
    [t.mail]: "bob@example.test",
    [t.pdf]: { ...file, name: "gone.txt", url: file.url.replace(/[^/]+$/, "gone-00000000.txt") },
  });
  const res = await (await t.send([bad, good], { fileFieldIds: [t.pdf] })).json();
  expect(res).toMatchObject({ sent: 1, failed: 1 });
  expect(res.errors[0]).toMatchObject({ to: "bob@example.test" });
  expect(res.errors[0].message).toContain("no longer in storage");

  const elsewhere = await t.send([good], {
    files: [{ url: "https://example.test/x.pdf", name: "x.pdf" }],
  });
  expect(await elsewhere.json()).toMatchObject({ sent: 0, failed: 1 });
});

test("the selection bar writes a grouped email with a file", async ({ browser }) => {
  const t = await invoices();
  await t.add({ [t.mail]: "ann@example.test", [t.number]: "F-1", [t.due]: 100 });
  await t.add({ [t.mail]: "ann@example.test", [t.number]: "F-2", [t.due]: 20 });
  const context = await browser.newContext({ storageState: await t.api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${t.workspaceId}/a/${t.appId}/t/${t.tableId}`);
  await page.getByRole("row").filter({ hasText: "F-1" }).getByRole("checkbox").first().check();
  await page.getByRole("row").filter({ hasText: "F-2" }).getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Email…" }).click();
  await page.getByPlaceholder(/^Subject/).fill(`${t.tag} invoices`);
  const options = page.getByTestId("bulk-email-options");
  await options.getByLabel(/One email per address/).check();
  // Inside the repeated part: where the cursor is, not at the end.
  const message = page.getByPlaceholder("Body", { exact: true });
  await message.evaluate((box: HTMLTextAreaElement) => {
    const at = box.value.indexOf("- ") + 2;
    box.setSelectionRange(at, at);
  });
  await options.getByLabel("Insert a field").selectOption({ label: "Number" });
  await expect(message).toHaveValue(`{{#each}}\n- {{${t.number}}}\n{{/each}}`);
  await options
    .locator('input[type="file"]')
    .setInputFiles({ name: "terms.txt", mimeType: "text/plain", buffer: Buffer.from("Terms") });
  await expect(options.getByText("terms.txt")).toBeVisible();
  await page.getByRole("button", { name: /^Send to/ }).click();
  await expect(page.getByText("1 sent", { exact: true })).toBeVisible();
  await expect.poll(() => sentSubjects(t.tag)).toEqual([`${t.tag} invoices`]);
  await context.close();
});

test("a workflow emails a colleague about each record, and nobody outside", async () => {
  const t = await invoices();
  const me = (await (await t.api.get("/api/auth/get-session")).json()) as {
    user: { email: string };
  };
  const file = await uploadText(t.api, t, "invoice.txt");
  await t.add({ [t.mail]: me.user.email, [t.number]: "F-1", [t.due]: 12, [t.pdf]: file });
  const stranger = await t.add({
    [t.mail]: "stranger@example.test",
    [t.number]: "F-2",
    [t.due]: 13,
  });
  const flows = `/api/workspaces/${t.workspaceId}/applications/${t.appId}/workflows`;
  const saved = await t.api.post(flows, {
    data: {
      name: "Remind",
      trigger: {
        kind: "manual",
        typeId: t.tableId,
        each: { match: "all", conditions: [{ fieldId: t.due, op: "gt", value: 0 }] },
      },
      actions: [
        {
          kind: "sendEmail",
          config: {
            to: `{{${t.mail}}}`,
            subject: `${t.tag} {{${t.number}}} {{${t.due}}}`,
            body: "Please pay.",
            fileFieldId: t.pdf,
          },
        },
        // Shows the run went past the refused email as well.
        { kind: "updateEntry", config: { data: { [t.number]: "done" } } },
      ],
    },
  });
  expect(saved.status(), await saved.text()).toBe(201);
  const { id } = (await saved.json()) as { id: string };
  const ran = await t.api.post(`${flows}/${id}/run`, { data: {} });
  expect(await ran.json()).toMatchObject({ records: 2 });
  await expect
    .poll(async () => {
      const list = await (await t.api.get(`${t.base}?typeId=${t.tableId}`)).text();
      return list.split('"done"').length - 1;
    })
    .toBeGreaterThanOrEqual(2);
  await expect.poll(() => sentSubjects(t.tag)).toEqual([`${t.tag} F-1 12.00 EUR`]);
  // B168: the refused one is on its record, with the reason.
  const timeline = await t.api.get(
    `${t.base}/${stranger}/timeline?typeId=${t.tableId}&kinds=email`,
  );
  expect((await timeline.json()).items).toMatchObject([
    {
      by: { kind: "automation", label: "Remind" },
      status: "failed",
      message: { error: expect.stringContaining("not in this workspace") },
    },
  ]);
});
