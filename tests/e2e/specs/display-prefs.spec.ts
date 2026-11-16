import { expect, test } from "./fixtures";
import { createField, createTable, entryPath, freshApp, signUp } from "./helpers";

/**
 * B34 — per-user display and accessibility preferences.
 *
 * Two halves worth checking end to end. The **store** has merge semantics that
 * are easy to get subtly wrong: B34's four keys share a JSONB column with
 * B35's zone, so an update to one must not erase the others, and returning a
 * setting to "auto" has to be said with an explicit null rather than an
 * omission. The **application** is a class on `<html>` that has to survive a
 * reload before the account query has even answered — the whole point of the
 * localStorage mirror is that a reader who set "larger text" never sees a
 * frame of small text again.
 */

test("preferences merge rather than replace, and null returns a setting to auto", async () => {
  const { api } = await signUp();
  const read = async () =>
    (
      (await (await api.get("/api/me/prefs")).json()) as {
        displayPrefs: Record<string, string>;
      }
    ).displayPrefs;

  expect(await read()).toEqual({});

  await api.post("/api/me/prefs", { data: { displayPrefs: { zone: "Europe/Paris" } } });
  await api.post("/api/me/prefs", { data: { displayPrefs: { dateOrder: "ymd" } } });
  // The zone survived a write that never mentioned it — B34 and B35 share the
  // column, and a replace here would silently move somebody's clock.
  expect(await read()).toEqual({ zone: "Europe/Paris", dateOrder: "ymd" });

  await api.post("/api/me/prefs", {
    data: { displayPrefs: { contrast: "more", textSize: "larger", dateMonth: "written" } },
  });
  expect(await read()).toEqual({
    zone: "Europe/Paris",
    dateOrder: "ymd",
    dateMonth: "written",
    contrast: "more",
    textSize: "larger",
  });

  // "auto" is the absence of a preference: the key goes away rather than
  // being stored as the string "auto", so the reader follows their device.
  await api.post("/api/me/prefs", { data: { displayPrefs: { contrast: null, dateOrder: null } } });
  const after = await read();
  expect(after.contrast).toBeUndefined();
  expect(after.dateOrder).toBeUndefined();
  expect(after.textSize).toBe("larger");
});

test("two settings saved at once both survive", async () => {
  const { api } = await signUp();
  // The Account screen saves on every change, so changing two settings in
  // quick succession puts two writes in flight against one row. When the merge
  // happened in JavaScript — read, combine, write back — both reads saw the
  // old row and the second write dropped the first, which showed up as a
  // setting that looked saved and was gone on the next load.
  await Promise.all([
    api.post("/api/me/prefs", { data: { displayPrefs: { textSize: "larger" } } }),
    api.post("/api/me/prefs", { data: { displayPrefs: { contrast: "more" } } }),
    api.post("/api/me/prefs", { data: { displayPrefs: { dateOrder: "ymd" } } }),
    api.post("/api/me/prefs", { data: { displayPrefs: { zone: "Europe/Paris" } } }),
  ]);
  const prefs = (await (await api.get("/api/me/prefs")).json()) as {
    displayPrefs: Record<string, string>;
  };
  expect(prefs.displayPrefs).toEqual({
    textSize: "larger",
    contrast: "more",
    dateOrder: "ymd",
    zone: "Europe/Paris",
  });
});

test("a value outside the allowed set is refused, not stored", async () => {
  const { api } = await signUp();
  // A stored junk value would reach `classList.add()` on every page load.
  const bad = await api.post("/api/me/prefs", {
    data: { displayPrefs: { textSize: "enormous" } },
  });
  expect(bad.ok()).toBeFalsy();
  const prefs = (await (await api.get("/api/me/prefs")).json()) as {
    displayPrefs: Record<string, string>;
  };
  expect(prefs.displayPrefs.textSize).toBeUndefined();
});

test("the account page applies contrast and text size, and they survive a reload", async ({
  browser,
}) => {
  const { api } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");

  const root = page.locator("html");
  await expect(page.getByTestId("pref-text-size")).toBeVisible();
  await expect(root).not.toHaveClass(/text-larger/);

  await page.getByTestId("pref-text-size").selectOption("larger");
  await page.getByTestId("pref-contrast").selectOption("more");
  await expect(root).toHaveClass(/text-larger/);
  await expect(root).toHaveClass(/contrast/);

  // The reload is the interesting part: the mirror has to put these back
  // before React mounts, or the reader gets a frame of exactly the text they
  // told us they cannot read.
  await page.reload();
  await expect(root).toHaveClass(/text-larger/);
  await expect(root).toHaveClass(/contrast/);
  // …and the controls come back showing what was saved, from the account.
  await expect(page.getByTestId("pref-text-size")).toHaveValue("larger");
  await expect(page.getByTestId("pref-contrast")).toHaveValue("more");

  // Back to "auto" clears the class rather than leaving it stuck on.
  await page.getByTestId("pref-text-size").selectOption("auto");
  await expect(root).not.toHaveClass(/text-larger/);
  await page.reload();
  await expect(root).not.toHaveClass(/text-larger/);

  await context.close();
});

test("the date-order preference reaches the record table's own date columns", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Widgets");
  const title = await createField(api, workspaceId, appId, table.id, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: table.id, data: { [title.id]: "Sprocket" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");
  await page.getByTestId("pref-date-order").selectOption("ymd");
  await expect(page.getByTestId("pref-date-order")).toHaveValue("ymd");

  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /got it/i }).click();
  await page
    .getByRole("navigation", { name: /data types/i })
    .getByRole("link", { name: /Widgets/ })
    .click();
  await expect(page.getByText("Sprocket")).toBeVisible();

  // The column picker lives in the Display menu (B84).
  await page.getByTestId("display-menu").click();
  await page.getByRole("checkbox", { name: "Created" }).check();
  await page.keyboard.press("Escape");

  // Year-first, because the reader asked for it — Created is a real date the
  // app renders, not chrome that gets to ignore the setting.
  const year = String(new Date().getFullYear());
  await expect(page.locator("tbody td").filter({ hasText: year }).first()).toContainText(
    new RegExp(`^${year}`),
  );

  await context.close();
});
