import AxeBuilder from "@axe-core/playwright";
import type { APIRequestContext } from "@playwright/test";
import { READY_THEMES } from "../../../packages/plugin-sdk/src/theme";
import { expect, type Page, test } from "./fixtures";
import { createTable, freshApp } from "./helpers";

/**
 * B180: an app can look like itself. What is checked here is what only the
 * screens can show: that a theme reaches every place an app is seen and no
 * other, that it is kept only when it is saved, and that it can be read.
 */

const ready = (name: string) => {
  const one = READY_THEMES.find((each) => each.name === name);
  if (!one) throw new Error(`no theme called ${name}`);
  return one;
};
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;

const wear = async (api: APIRequestContext, workspaceId: string, appId: string, name: string) => {
  const { main, theme } = ready(name);
  const answer = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { brandColor: main, theme } },
  });
  expect(answer.ok(), await answer.text()).toBe(true);
};

const expectTheme = (page: Page, name: string) =>
  expect(page.locator("body")).toHaveCSS("background-color", rgb(ready(name).theme.page));
const expectNoTheme = async (page: Page) => {
  await expect(page.locator("html")).not.toHaveClass(/app-theme/);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
};

test("a theme is tried on the app, kept when it is saved, and changed by hand", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await expectNoTheme(page);

  const openThemes = async () => {
    await page.getByRole("button", { name: /⚙️ Settings/ }).click();
    await section.getByRole("button", { name: "Choose a theme" }).click();
  };
  const section = page.getByTestId("theme-section");
  await openThemes();
  await section.getByRole("button", { name: "Terracotta" }).click();
  await expectTheme(page, "Terracotta");
  await section.getByRole("button", { name: "Cancel" }).click();
  await expectNoTheme(page);

  // Left without saving: the app is as it was.
  await section.getByRole("button", { name: "Lagoon" }).click();
  await expectTheme(page, "Lagoon");
  await page.keyboard.press("Escape");
  await expectNoTheme(page);

  await openThemes();
  await section.getByRole("button", { name: "Terracotta" }).click();
  await section.getByRole("button", { name: "Change it to your taste" }).click();
  await section.getByLabel("Corners").selectOption("square");
  // Too dark for a background: made lighter, and said so.
  await section.getByLabel("Page background").fill("#335577");
  await expect(section.getByRole("status")).toContainText("have to be light");
  await section.getByLabel("Page background").fill("#e0f0ff");
  await section.getByRole("button", { name: "Save theme" }).click();
  await expect(section.getByRole("button", { name: "Save theme" })).toHaveCount(0);
  await page.reload();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(224, 240, 255)");

  // The platform's own pages are not the app's.
  await page.goto(`/w/${workspaceId}`);
  await expectNoTheme(page);

  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await openThemes();
  await section.getByRole("button", { name: "No theme" }).click();
  await expectNoTheme(page);
  await context.close();
});

test("a theme is everywhere the app is seen, and goes with it", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Widgets");
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;
  await wear(api, workspaceId, appId, "Fjord");
  await api.patch(base, { data: { open: true, config: { portalSignup: true } } });
  const view = await (
    await api.post(`${base}/perspectives`, {
      data: { typeId: table.id, name: "Public list", viewKind: "table", config: {} },
    })
  ).json();
  const shared = await (
    await api.post(`${base}/perspectives/${view.id}/share`, { data: {} })
  ).json();
  const form = await (await api.post(`${base}/types/${table.id}/create-link`, { data: {} })).json();

  const visitor = await (await browser.newContext()).newPage();
  for (const address of [
    `/open/${workspaceId}/${appId}`,
    `/portal/${workspaceId}/${appId}`,
    `/p/${shared.token}`,
    `/create/${workspaceId}/${form.secret}`,
  ]) {
    await visitor.goto(address);
    await expectTheme(visitor, "Fjord");
  }
  // Somebody reading in the dark gets the theme's dark mode.
  await visitor.emulateMedia({ colorScheme: "dark" });
  await expect(visitor.locator("html")).toHaveClass(/dark/);
  await expect(visitor.locator("body")).not.toHaveCSS(
    "background-color",
    rgb(ready("Fjord").theme.page),
  );

  const definition = await (await api.get(`${base}/definition`)).json();
  const copied = await api.post(`/api/workspaces/${workspaceId}/applications/import`, {
    data: definition,
  });
  expect(copied.ok(), await copied.text()).toBe(true);
  const apps = (await (await api.get(`/api/workspaces/${workspaceId}/applications`)).json()) as {
    id: string;
    config: { theme?: unknown } | null;
  }[];
  const copy = apps.find((app) => app.id !== appId && app.config?.theme);
  expect(copy?.config?.theme).toEqual(ready("Fjord").theme);
});

test("what is not a theme is refused, and the rest of the settings stay", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const patch = (config: Record<string, unknown>) =>
    api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, { data: { config } });
  for (const theme of [{ page: "#101010" }, { font: "Comic Sans" }, { text: "red}" }])
    expect((await patch({ theme })).status(), JSON.stringify(theme)).toBe(400);
  await patch({ welcomeMessage: "Hello" });
  const kept = await (await patch({ theme: { corners: "round" } })).json();
  expect(kept.config).toMatchObject({ welcomeMessage: "Hello", theme: { corners: "round" } });
});

test("every ready-made theme can be read, in light and in dark", async ({ browser }) => {
  test.setTimeout(180_000);
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /start from a template/i }).click();
  await page.getByPlaceholder("Search templates…").fill("Sales and tenders");
  await page.getByRole("button", { name: /Sales and tenders/ }).click();
  await page.getByText("Companies", { exact: true }).first().click();
  await expect(page.getByRole("row", { name: /Maison Alderney/ })).toBeVisible();
  const appId = /app_[^/?]+/.exec(
    await page.evaluate(async (workspace) => {
      const apps = await (await fetch(`/api/workspaces/${workspace}/applications`)).json();
      return apps.find((app: { name: string }) => app.name.startsWith("Sales")).id;
    }, workspaceId),
  )?.[0] as string;

  for (const { name } of READY_THEMES) {
    await wear(api, workspaceId, appId, name);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.reload();
      await expect(page.getByRole("row", { name: /Maison Alderney/ })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const { violations } = await new AxeBuilder({ page })
        .withRules(["color-contrast"])
        // An option's own colour is its maker's choice, and no theme touches it.
        .exclude('[style*="background-color"]')
        .analyze();
      // Soft: which themes fail is worth more than that one does.
      expect
        .soft(
          violations.flatMap((each) =>
            each.nodes.map((node) => `${node.html} ${node.failureSummary}`),
          ),
          `${name}, ${colorScheme}`,
        )
        .toEqual([]);
    }
  }
  await context.close();
});
