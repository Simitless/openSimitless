import { type Browser, expect, type Page, test } from "./fixtures";
import { createField, freshApp } from "./helpers";

/**
 * B102 — the step canvases (a workflow's chain, a wizard's steps) hid every
 * node each time they were redrawn, until the canvas library had measured
 * them again: a frame, usually. A redraw is anything — a keystroke in a
 * step, the list behind the editor being read again. A button that is hidden
 * when the mouse is let go does not get the click, so now and then a click on
 * the canvas did nothing, and that is what three one-off failures of this
 * suite turned out to be.
 */
async function openEditors(browser: Browser) {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Name");
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  return {
    api,
    context,
    page,
    address: `/w/${workspaceId}/a/${appId}/workflows`,
    wizards: `/api/workspaces/${workspaceId}/applications/${appId}/wizards`,
  };
}

/** From now on, count every time a node that is on the canvas gets hidden. */
async function countHidings(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const counter = window as unknown as { hidings: number };
    counter.hidings = 0;
    new MutationObserver((records) => {
      for (const record of records) {
        const node = record.target as HTMLElement;
        if (node.classList.contains("react-flow__node") && node.style.visibility === "hidden") {
          counter.hidings += 1;
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"] });
  });
  return () => page.evaluate(() => (window as unknown as { hidings: number }).hidings);
}

test("a wizard's canvas does not hide its steps when it is redrawn", async ({ browser }) => {
  const { context, page, address } = await openEditors(browser);
  await page.goto(address);
  await page.getByPlaceholder("New wizard name").fill("Onboarding");
  await page.getByRole("button", { name: "Add wizard" }).click();
  const editor = page.getByTestId("wizard-editor");
  await expect(editor.getByTitle("Insert a step here")).toBeVisible();

  const hidings = await countHidings(page);
  // Each of these redraws the canvas without adding a node to it.
  const welcome = editor.getByPlaceholder("Shown before the first step (optional)");
  await welcome.fill("Hello");
  await welcome.fill("Hello there");
  await expect(welcome).toHaveValue("Hello there");

  expect(await hidings()).toBe(0);
  await context.close();
});

test("a workflow's canvas does not hide its steps when it is redrawn", async ({ browser }) => {
  const { context, page, address } = await openEditors(browser);
  await page.goto(address);
  await page.getByRole("button", { name: /new workflow/i }).click();
  await page.getByTitle("Insert a step here").click();
  const actionEditor = page.getByTestId("workflow-action-editor");
  await expect(actionEditor.getByTestId("workflow-action-kind")).toBeVisible();

  const hidings = await countHidings(page);
  // Changing the kind of the step redraws the canvas with the same nodes.
  await actionEditor.getByTestId("workflow-action-kind").selectOption("createEntry");
  await expect(actionEditor.getByTestId("config-field-typeId")).toBeVisible();

  expect(await hidings()).toBe(0);
  await context.close();
});

test("a press on the canvas still counts when the canvas is redrawn before the release", async ({
  browser,
}) => {
  const { api, context, page, address, wizards } = await openEditors(browser);
  // The library measures nodes with a ResizeObserver, and a hidden node comes
  // back when that reports — a frame later, which no test can aim at. So its
  // reports are held back here by a third of a second, and the frame becomes a
  // window wide enough to let go of the mouse in.
  await page.addInitScript(() => {
    const Native = window.ResizeObserver;
    window.ResizeObserver = class extends Native {
      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          setTimeout(() => callback(entries, observer), 300);
        });
      }
    };
  });
  await page.goto(address);
  await page.getByPlaceholder("New wizard name").fill("Onboarding");
  await page.getByRole("button", { name: "Add wizard" }).click();
  const editor = page.getByTestId("wizard-editor");
  const plus = editor.getByTitle("Insert a step here").first();
  await expect(plus).toBeVisible();
  // Let the canvas finish arriving: it slides into place for a fifth of a second.
  await page.waitForTimeout(800);

  const box = (await plus.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();

  // Somebody else adds a wizard. The list behind the editor is read again,
  // and the editor is redrawn with it.
  const read = page.waitForResponse(
    (response) => response.url().endsWith("/wizards") && response.request().method() === "GET",
  );
  const made = await api.post(wizards, { data: { name: "Somebody else's" } });
  expect(made.ok(), await made.text()).toBeTruthy();
  await read;
  await expect(page.getByText("Somebody else's")).toBeVisible();

  await page.mouse.up();
  await expect(editor.getByTestId("wizard-step-editor")).toBeVisible();
  await context.close();
});
