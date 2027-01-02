import { expect, test } from "./fixtures";
import {
  addMember,
  createField,
  createTable,
  entryPath,
  freshApp,
  openDisplayMenu,
} from "./helpers";

/**
 * B178: a record's page, arranged. Deals point at one company each and people
 * at several, because a list of links is asked about differently.
 */
async function company() {
  const made = await freshApp();
  const { api, workspaceId, appId, tableId } = made;
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  await createField(api, workspaceId, appId, tableId, "text", "City");
  const deals = await createTable(api, workspaceId, appId, "Deals");
  const dealName = await createField(api, workspaceId, appId, deals.id, "text", "Subject");
  const dealOf = await createField(api, workspaceId, appId, deals.id, "objectselect", "Company", {
    targetTypeId: tableId,
  });
  const people = await createTable(api, workspaceId, appId, "People");
  const personName = await createField(api, workspaceId, appId, people.id, "text", "Full name");
  const personOf = await createField(
    api,
    workspaceId,
    appId,
    people.id,
    "multiselect",
    "Works for",
    {
      targetTypeId: tableId,
    },
  );
  const add = async (typeId: string, data: Record<string, unknown>) => {
    const response = await api.post(entryPath(workspaceId, appId), { data: { typeId, data } });
    expect(response.ok(), await response.text()).toBeTruthy();
    return ((await response.json()) as { id: string }).id;
  };
  const acme = await add(tableId, { [name.id]: "Acme" });
  const other = await add(tableId, { [name.id]: "Other" });
  await add(deals.id, { [dealName.id]: "Ours", [dealOf.id]: acme });
  await add(deals.id, { [dealName.id]: "Theirs", [dealOf.id]: other });
  await add(people.id, { [personName.id]: "Works for both", [personOf.id]: [other, acme] });
  await add(people.id, { [personName.id]: "Only theirs", [personOf.id]: [other] });
  return {
    ...made,
    deals,
    dealOf,
    people,
    url: `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${acme}`,
  };
}

test("a maker arranges a record's page, and it stays arranged", async ({ browser }) => {
  const { api, url } = await company();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  await expect(page.getByTestId("record-page")).toHaveCount(0);
  await page.getByRole("button", { name: "Arrange this page" }).click();

  // Something to start from: the record, and both tables that point at it.
  const blocks = page.getByTestId("record-page").locator("section[data-block]");
  const block = (title: string) =>
    blocks.filter({ has: page.getByRole("button", { name: title, exact: false }) });
  await expect(block("Deals").getByTestId("related-row")).toHaveText(["Ours"]);
  await expect(block("People").getByTestId("related-row")).toHaveText(["Works for both"]);
  await expect(block("Details")).toContainText("City");

  await page.getByLabel("Title of the block").nth(1).fill("What we sell them");
  await page.getByRole("button", { name: "Remove Timeline" }).click();
  await page.getByRole("button", { name: "Save the page" }).click();
  await expect(page.getByTestId("record-layout-editor")).toHaveCount(0);
  await page.reload();
  const sales = block("What we sell them");
  await expect(sales.getByTestId("related-row")).toHaveText(["Ours"]);
  await expect(page.getByTestId("timeline")).toHaveCount(0);

  // What is added there is linked to this record without anybody saying so.
  await sales.getByRole("button", { name: "+ Add one" }).click();
  await expect(sales.getByText("Acme")).toBeVisible();
  await sales.getByLabel("Subject").fill("A second one");
  await sales.getByRole("button", { name: /^(save|create|add)/i }).click();
  await expect(sales.getByTestId("related-row")).toHaveCount(2);
  const people = block("People");
  await people.getByRole("button", { name: "+ Add one" }).click();
  await people.getByLabel("Full name").fill("Somebody new");
  await people.getByRole("button", { name: /^(save|create|add)/i }).click();
  await expect(people.getByTestId("related-row")).toHaveCount(2);

  await page.getByRole("button", { name: "Arrange this page" }).click();
  await page.getByRole("button", { name: "Back to the standard page" }).click();
  await expect(page.getByTestId("record-page")).toHaveCount(0);
  await context.close();
});

test("somebody who may not change the table reads the page and cannot arrange it", async ({
  browser,
}) => {
  const made = await company();
  const { api, workspaceId, appId, tableId, deals, dealOf, url } = made;
  const saved = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    {
      data: {
        config: {
          recordLayout: {
            columns: ["narrow", "wide"],
            blocks: [
              { kind: "fields", column: 1 },
              { kind: "related", column: 2, typeId: deals.id, fieldId: dealOf.id },
              // Of a table that is not there, as after a deletion.
              { kind: "related", column: 2, typeId: "typ_gone", fieldId: "typ_gone2" },
            ],
          },
        },
      },
    },
  );
  expect(saved.ok()).toBeTruthy();
  const member = await addMember(api, workspaceId);
  const context = await browser.newContext({ storageState: await member.api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  await expect(page.getByTestId("related-row")).toHaveText(["Ours"]);
  await expect(page.locator("section[data-block]")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Arrange this page" })).toHaveCount(0);
  await context.close();
});

test("a list can be made compact, and a saved view keeps it", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await company();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  const row = page.getByRole("row", { name: /Acme/ });
  const before = (await row.boundingBox())?.height ?? 0;
  await openDisplayMenu(page);
  await page.getByLabel("Compact rows").check();
  await expect.poll(async () => (await row.boundingBox())?.height ?? 0).toBeLessThan(before);

  page.once("dialog", (dialog) => dialog.accept("Dense"));
  await page.getByTitle("Perspectives — saved views of this data").click();
  await page.getByRole("button", { name: /Save current as perspective/ }).click();
  await expect(page.getByText("Dense")).toBeVisible();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await expect.poll(async () => (await row.boundingBox())?.height ?? 0).toBe(before);
  await page.getByTitle("Perspectives — saved views of this data").click();
  await page.getByRole("button", { name: "Dense", exact: true }).click();
  await expect.poll(async () => (await row.boundingBox())?.height ?? 0).toBeLessThan(before);
  await context.close();
});
