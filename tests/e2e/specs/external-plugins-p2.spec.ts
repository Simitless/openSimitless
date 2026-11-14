import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "./fixtures";
import { API_BASE, createField, dataOf, entryPath, freshApp, openSettingsSection } from "./helpers";

/**
 * B42 P2 — a plugin that WRITES, a plugin that replaces a field's editor,
 * and the catalogue an admin discovers both from.
 *
 * As in P1, the fixture below IS the third-party plugin: pages served from a
 * separate local origin, speaking the postMessage/MessageChannel protocol by
 * hand rather than through the SDK. That is deliberate — what these tests
 * pin is the wire contract an external author actually programs against, and
 * a fixture that imported the SDK would prove only that the SDK agrees with
 * itself.
 *
 * The refusal is the important test here. Locks, ACL and validation all sit
 * behind the API, so a plugin write that reached the API would be governed
 * by them; what nothing else can catch is a page that simply *asks* to write
 * without the manifest having declared it. That check lives in the host, and
 * `refuses to write` below is the only thing standing on it.
 */

/** The port PLUGIN_CATALOGUE_URL points at (see playwright.config.ts). */
const CATALOGUE_PORT = 5991;

/**
 * A view that writes on demand. `run()` is called from the test through
 * `page.evaluate`, so the assertions can await a specific write rather than
 * racing a page that writes on load.
 */
const WRITE_VIEW_HTML = `<!doctype html>
<meta charset="utf-8">
<div id="out">waiting for host</div>
<script>
  let port = null;
  let nextId = 0;
  const settlers = new Map();
  window.state = { canWrite: null, entries: [], fields: [] };
  window.addEventListener("message", (event) => {
    const message = event.data;
    if (!message || message.protocol !== "simitless-view" || message.type !== "connect") return;
    port = event.ports[0];
    if (!port) return;
    port.onmessage = (portEvent) => {
      const payload = portEvent.data;
      if (payload && payload.type === "data") {
        window.state = payload.data;
        document.getElementById("out").textContent =
          "canWrite=" + payload.data.canWrite + " rows=" + payload.data.entries.length;
        return;
      }
      if (payload && payload.type === "result") {
        const settler = settlers.get(payload.requestId);
        if (!settler) return;
        settlers.delete(payload.requestId);
        settler(payload);
      }
    };
    port.postMessage({ type: "ready" });
  });
  window.ask = (type, body) =>
    new Promise((resolve) => {
      const requestId = ++nextId;
      settlers.set(requestId, resolve);
      port.postMessage(Object.assign({ type, requestId }, body));
    });
</script>`;

/**
 * A widget that hands back whatever the test types. It shows the value it was
 * pushed, so the echo guard (host must not push a value straight back) is
 * observable rather than inferred.
 */
const WIDGET_HTML = `<!doctype html>
<meta charset="utf-8">
<div id="seen">no value yet</div>
<div id="pushes">0</div>
<script>
  let port = null;
  let pushes = 0;
  window.addEventListener("message", (event) => {
    const message = event.data;
    if (!message || message.protocol !== "simitless-widget" || message.type !== "connect") return;
    port = event.ports[0];
    if (!port) return;
    port.onmessage = (portEvent) => {
      const payload = portEvent.data;
      if (!payload || payload.type !== "data") return;
      pushes += 1;
      document.getElementById("pushes").textContent = String(pushes);
      document.getElementById("seen").textContent =
        payload.data.kind + ":" + JSON.stringify(payload.data.value ?? null);
    };
    port.postMessage({ type: "ready" });
    port.postMessage({ type: "resize", height: 90 });
  });
  window.setValue = (value) => port.postMessage({ type: "change", value });
</script>`;

const MANIFEST = (origin: string) => ({
  name: "com.example.editor",
  version: "2.0.0",
  displayName: "Editor Plugin",
  views: [
    // Two views, one declaring `write` and one not — the pair is the point:
    // the same page is served for both, so anything that lets the read-only
    // one write is a host bug rather than a page bug.
    { kind: "writer", name: "Writing View", url: `${origin}/write-view.html`, write: true },
    { kind: "reader", name: "Reading View", url: `${origin}/write-view.html` },
  ],
  widgets: [{ kind: "shout", name: "Shouty Editor", url: `${origin}/widget.html`, for: ["text"] }],
});

/** Serve the manifest, the pages and the catalogue, as a plugin host would. */
async function pluginHost(port: number): Promise<{ origin: string; close: () => Promise<void> }> {
  const server = http.createServer((request, response) => {
    // Open CORS: serving these cross-origin-readable is exactly how an author
    // opts into installability, and how a catalogue opts into discovery.
    response.setHeader("Access-Control-Allow-Origin", "*");
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    if (request.url === "/manifest.json") {
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(MANIFEST(origin)));
      return;
    }
    if (request.url === "/catalogue.json") {
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify({
          entries: [
            {
              name: "com.example.editor",
              displayName: "Editor Plugin",
              description: "Writes records and replaces a text editor",
              manifestUrl: `${origin}/manifest.json`,
            },
            // A malformed row beside a good one: discovery must survive it.
            { name: "com.example.broken" },
          ],
        }),
      );
      return;
    }
    if (request.url === "/write-view.html" || request.url === "/widget.html") {
      response.setHeader("Content-Type", "text/html");
      response.end(request.url === "/widget.html" ? WIDGET_HTML : WRITE_VIEW_HTML);
      return;
    }
    response.statusCode = 404;
    response.end("not found");
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

async function peopleTable() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;
  return { ...app, nameFieldId: name.id, entryId };
}

const pluginsPath = (workspaceId: string) => `${API_BASE}/api/workspaces/${workspaceId}/plugins`;

async function openTableView(page: import("@playwright/test").Page, url: string, view: string) {
  await page.goto(url);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await page.getByTitle("Display as").click();
  await page.getByTestId("view-picker").getByText(view).click();
}

test("a declared view writes real records; an undeclared one is refused by the host", async ({
  browser,
}) => {
  const host = await pluginHost(0);
  try {
    const { api, workspaceId, appId, tableId, nameFieldId, entryId } = await peopleTable();
    const manifest = await (await fetch(`${host.origin}/manifest.json`)).json();
    const installed = await api.post(pluginsPath(workspaceId), {
      data: { url: `${host.origin}/manifest.json`, manifest },
    });
    expect(installed.status(), await installed.text()).toBe(201);

    const context = await browser.newContext({ storageState: await api.storageState() });
    const page = await context.newPage();
    const url = `/w/${workspaceId}/a/${appId}`;

    // The declared view is told it may write, and its patch lands.
    await openTableView(page, url, "Writing View");
    const frame = page.frameLocator("[data-testid='external-view'] iframe");
    await expect(frame.locator("#out")).toHaveText("canWrite=true rows=1");
    const patched = await frame
      .locator("body")
      .evaluate(
        (_body, args) =>
          (window as unknown as { ask: (t: string, b: unknown) => Promise<{ ok: boolean }> }).ask(
            "patch",
            { entryId: args.entryId, data: { [args.fieldId]: "Ada Lovelace" } },
          ),
        { entryId, fieldId: nameFieldId },
      );
    expect(patched.ok, "a declared write is forwarded").toBe(true);

    const created = await frame.locator("body").evaluate(
      (_body, fieldId) =>
        (
          window as unknown as {
            ask: (t: string, b: unknown) => Promise<{ ok: boolean; id?: string }>;
          }
        ).ask("create", { data: { [fieldId]: "Grace" } }),
      nameFieldId,
    );
    expect(created.ok).toBe(true);
    expect(created.id, "create resolves with the new record's id").toBeTruthy();

    // The SAME page under the view that did NOT declare `write` is refused —
    // the capability is the host's to grant from the install snapshot, never
    // the page's to assume.
    await openTableView(page, url, "Reading View");
    const readerFrame = page.frameLocator("[data-testid='external-view'] iframe");
    await expect(readerFrame.locator("#out")).toContainText("canWrite=false");
    const refused = await readerFrame.locator("body").evaluate(
      (_body, args) =>
        (
          window as unknown as {
            ask: (t: string, b: unknown) => Promise<{ ok: boolean; error?: string }>;
          }
        ).ask("patch", { entryId: args.entryId, data: { [args.fieldId]: "not allowed" } }),
      { entryId, fieldId: nameFieldId },
    );
    expect(refused.ok, "an undeclared write is refused").toBe(false);
    expect(refused.error).toContain("may not write");

    const rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
    ).json()) as { id: string; data: Record<string, unknown> }[];
    const edited = rows.find((row) => row.id === entryId);
    expect(dataOf(edited!)[nameFieldId], "the declared write landed").toBe("Ada Lovelace");
    expect(rows).toHaveLength(2);
    expect(
      rows.map((row) => dataOf(row)[nameFieldId]).sort(),
      "and the refused one wrote nothing",
    ).toEqual(["Ada Lovelace", "Grace"]);

    await context.close();
  } finally {
    await host.close();
  }
});

test("a widget replaces a field's editor, and what it stores is still the base kind's value", async ({
  browser,
}) => {
  const host = await pluginHost(0);
  try {
    const { api, workspaceId, appId, tableId, nameFieldId, entryId } = await peopleTable();
    const manifest = await (await fetch(`${host.origin}/manifest.json`)).json();
    expect(
      (
        await api.post(pluginsPath(workspaceId), {
          data: { url: `${host.origin}/manifest.json`, manifest },
        })
      ).status(),
    ).toBe(201);
    // Point the field at the widget, the way the schema panel's picker does.
    const configured = await api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${nameFieldId}`,
      { data: { config: { widget: "ext:com.example.editor:shout" } } },
    );
    expect(configured.ok(), await configured.text()).toBeTruthy();

    const context = await browser.newContext({ storageState: await api.storageState() });
    const page = await context.newPage();
    await page.goto(`/w/${workspaceId}/a/${appId}`);
    const tour = page.getByRole("button", { name: /got it/i });
    if (await tour.isVisible().catch(() => false)) await tour.click();
    await page.getByRole("button", { name: /^🗂/ }).first().click();
    await page.getByRole("button", { name: /Form/ }).click();

    // The built-in text input is gone; the plugin's page is the editor, and
    // it was pushed the stored value in the base kind's shape.
    const widget = page.frameLocator("iframe[data-testid='external-widget']");
    await expect(widget.locator("#seen")).toHaveText('text:"Ada"');
    await expect(page.getByLabel("Name")).toHaveCount(0);

    await widget
      .locator("body")
      .evaluate((_body) =>
        (window as unknown as { setValue: (value: unknown) => void }).setValue("ADA!"),
      );
    // The echo guard: handing a value up must not push the same value back
    // down, which would reset a widget mid-interaction.
    await expect(widget.locator("#seen")).toHaveText('text:"Ada"');

    // An existing record saves as it is edited (B82) — a widget's value goes
    // the same way as a built-in input's, which is the point of this test.
    await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
    await page.getByTestId("autosave-done").click();

    const rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
    ).json()) as { id: string; data: Record<string, unknown> }[];
    const row = rows.find((candidate) => candidate.id === entryId)!;
    expect(dataOf(row)[nameFieldId], "stored as the base kind's value, not a blob").toBe("ADA!");

    await context.close();
  } finally {
    await host.close();
  }
});

test("the catalogue offers a plugin, and choosing it installs through the same path", async ({
  browser,
}) => {
  const host = await pluginHost(CATALOGUE_PORT);
  try {
    const { api, workspaceId } = await peopleTable();
    const context = await browser.newContext({ storageState: await api.storageState() });
    const page = await context.newPage();
    await page.goto(`/w/${workspaceId}/settings`);
    await openSettingsSection(page, /plugins/i);

    // One good entry beside one malformed one: the bad row is dropped rather
    // than taking discovery down with it.
    const catalogue = page.getByTestId("plugin-catalogue");
    await expect(catalogue).toContainText("Editor Plugin");
    await expect(catalogue.getByRole("listitem")).toHaveCount(1);

    // Choosing only fills the box — the install that follows is the same
    // browser-fetch, server-validate, store-a-snapshot path as a typed URL.
    await catalogue.getByRole("button", { name: /choose/i }).click();
    await expect(page.getByTestId("plugin-url")).toHaveValue(`${host.origin}/manifest.json`);
    await page.getByRole("button", { name: /^install$/i }).click();

    const installed = page.getByTestId("installed-plugin");
    await expect(installed).toContainText("Editor Plugin");
    // A view that edits records is the one thing worth seeing without
    // opening anything, so it is a chip on the row.
    await expect(installed.getByTestId("plugin-writes")).toBeVisible();
    // And the catalogue now says so rather than offering it again.
    await expect(catalogue.getByRole("button", { name: /installed/i })).toBeDisabled();

    await context.close();
  } finally {
    await host.close();
  }
});

test("the server refuses a manifest that offers nothing at all", async () => {
  const { api, workspaceId } = await peopleTable();
  const refused = await api.post(pluginsPath(workspaceId), {
    data: {
      url: "https://example.com/manifest.json",
      manifest: { name: "com.example.empty", version: "1.0.0", displayName: "Empty" },
    },
  });
  expect(refused.status()).toBe(400);
  expect(await refused.text()).toContain("offers no views");
});
