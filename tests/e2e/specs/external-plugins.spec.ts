import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { API_BASE, createField, entryPath, freshApp, openSettingsSection } from "./helpers";

/**
 * B42 — runtime plugin loading. The fixture below IS a third-party plugin: a
 * manifest and a view page served from a separate local origin, speaking the
 * postMessage/MessageChannel protocol by hand rather than through the SDK —
 * so what these tests pin is the wire contract itself, the thing an external
 * author actually programs against.
 *
 * The install flow is browser-fetches-manifest (the server never fetches
 * anything — no SSRF surface), which is also why this CAN be tested end to
 * end: the connector suite's SSRF guard makes a server-side fetch of
 * localhost untestable by design, but here localhost is just another origin
 * the browser can reach.
 */

const VIEW_HTML = `<!doctype html>
<meta charset="utf-8">
<div id="out">waiting for host</div>
<script>
  window.addEventListener("message", (event) => {
    const message = event.data;
    if (!message || message.protocol !== "simitless-view" || message.type !== "connect") return;
    const port = event.ports[0];
    if (!port) return;
    port.onmessage = (portEvent) => {
      const payload = portEvent.data;
      if (!payload || payload.type !== "data") return;
      const nameField = payload.data.fields.find((field) => field.name === "Name");
      const names = payload.data.entries
        .map((entry) => String((nameField && entry.data[nameField.id]) ?? ""))
        .filter(Boolean)
        .sort();
      document.getElementById("out").textContent =
        payload.data.entries.length + " records: " + names.join(", ");
    };
    port.postMessage({ type: "ready" });
    port.postMessage({ type: "resize", height: 240 });
  });
</script>`;

/** Serve a manifest + view page like a plugin author's static host would. */
async function pluginHost(): Promise<{ origin: string; close: () => Promise<void> }> {
  const server = http.createServer((request, response) => {
    // Open CORS on everything: serving the manifest cross-origin-readable is
    // exactly how an author opts into installability.
    response.setHeader("Access-Control-Allow-Origin", "*");
    const { port } = server.address() as AddressInfo;
    if (request.url === "/manifest.json") {
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify({
          name: "com.example.fixture",
          version: "1.0.0",
          displayName: "Fixture Plugin",
          views: [
            { kind: "listing", name: "Fixture Listing", url: `http://127.0.0.1:${port}/view.html` },
          ],
        }),
      );
      return;
    }
    if (request.url === "/view.html") {
      response.setHeader("Content-Type", "text/html");
      response.end(VIEW_HTML);
      return;
    }
    response.statusCode = 404;
    response.end("not found");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

async function peopleTable() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  for (const person of ["Ada", "Grace"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: person } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  return app;
}

const pluginsPath = (workspaceId: string) => `${API_BASE}/api/workspaces/${workspaceId}/plugins`;

test("install through the settings UI, then the external view renders real records over the bridge", async ({
  browser,
}) => {
  const host = await pluginHost();
  try {
    const { api, workspaceId, appId } = await peopleTable();

    const context = await browser.newContext({ storageState: await api.storageState() });
    const page = await context.newPage();

    // Install: the BROWSER fetches the manifest (CORS) and posts it.
    await page.goto(`/w/${workspaceId}/settings`);
    await openSettingsSection(page, /plugins/i);
    await page.getByTestId("plugin-url").fill(`${host.origin}/manifest.json`);
    await page.getByRole("button", { name: /install/i }).click();
    const installed = page.getByTestId("installed-plugin");
    await expect(installed).toContainText("Fixture Plugin");
    await expect(installed).toContainText("com.example.fixture · v1.0.0");

    // The new view kind appears in the picker and renders the plugin's page
    // in a sandboxed iframe, which repaints from pushed data.
    await page.goto(`/w/${workspaceId}/a/${appId}`);
    const tour = page.getByRole("button", { name: /got it/i });
    if (await tour.isVisible().catch(() => false)) await tour.click();
    await page.getByRole("button", { name: /^🗂/ }).first().click();
    // The picker lives in the "Display as" dropdown; open it first.
    await page.getByTitle("Display as").click();
    await page.getByTestId("view-picker").getByText("Fixture Listing").click();

    const frame = page.frameLocator("[data-testid='external-view'] iframe");
    await expect(frame.locator("#out")).toHaveText("2 records: Ada, Grace");
    // The frame asked for 240px and the host obeyed (clamped).
    await expect(page.locator("[data-testid='external-view'] iframe")).toHaveCSS("height", "240px");

    await context.close();
  } finally {
    await host.close();
  }
});

test("the server refuses a manifest that names code instead of a page", async () => {
  const { api, workspaceId } = await peopleTable();
  const refused = await api.post(pluginsPath(workspaceId), {
    data: {
      url: "https://example.com/manifest.json",
      manifest: {
        name: "com.example.evil",
        version: "1.0.0",
        displayName: "Evil",
        views: [{ kind: "xss", name: "XSS", url: "javascript:alert(1)" }],
      },
    },
  });
  expect(refused.status()).toBe(400);
  expect(await refused.text()).toContain("http");
});

test("uninstalling leaves stored perspectives with a plugin-missing notice, not a crash", async ({
  browser,
}) => {
  const host = await pluginHost();
  try {
    const { api, workspaceId, appId, tableId } = await peopleTable();
    // Install API-side (the spec fetches the manifest the way the browser would).
    const manifest = await (await fetch(`${host.origin}/manifest.json`)).json();
    const installed = await api.post(pluginsPath(workspaceId), {
      data: { url: `${host.origin}/manifest.json`, manifest },
    });
    expect(installed.status(), await installed.text()).toBe(201);
    const { id: pluginId } = (await installed.json()) as { id: string };

    // A perspective stores the namespaced kind like any other view kind.
    const perspective = await api.post(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
      {
        data: {
          typeId: tableId,
          name: "Plugin view",
          viewKind: "ext:com.example.fixture:listing",
          config: {},
        },
      },
    );
    expect(perspective.ok(), await perspective.text()).toBeTruthy();
    const { id: perspectiveId } = (await perspective.json()) as { id: string };

    const removed = await api.delete(`${pluginsPath(workspaceId)}/${pluginId}`);
    expect(removed.ok(), await removed.text()).toBeTruthy();

    const context = await browser.newContext({ storageState: await api.storageState() });
    const page = await context.newPage();
    await page.goto(`/w/${workspaceId}/a/${appId}?ppv=${perspectiveId}`);
    const tour = page.getByRole("button", { name: /got it/i });
    if (await tour.isVisible().catch(() => false)) await tour.click();
    await page.getByRole("button", { name: /^🗂/ }).first().click();
    await expect(page.getByTestId("external-view-missing")).toBeVisible();

    await context.close();
  } finally {
    await host.close();
  }
});
