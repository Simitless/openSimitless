import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

// FIXME(live-pass): scaffold from #87 — the flow never reaches the rich-text editor (.ProseMirror stays hidden). Needs iterating against a
// running app to script the real UI flow; this environment cannot run the
// stack (no database), so it is skipped VISIBLY rather than left red.
/**
 * H6 — rich-text collaboration authorises the join (write-ACL) and syncs edits
 * between two clients over the Yjs WebSocket. This opens the SAME record's
 * rich-text field in two browser contexts and checks an edit in one appears in
 * the other.
 *
 * NOTE: best-effort UI spec. The collab editor mounts only for an EXISTING
 * record's richtext field; selectors follow the current EntryForm/richtext
 * markup and may need a pass. Verify H6 by hand first if this doesn't go green.
 */
test.fixme("rich-text edits sync between two clients on the same field", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>start</p>" } },
  });
  expect(entry.ok()).toBeTruthy();
  const { id: entryId } = (await entry.json()) as { id: string };

  const storageState = await api.storageState();
  const url = `/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}`;

  const ctxA = await browser.newContext({ storageState });
  const ctxB = await browser.newContext({ storageState });
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  await a.goto(url);
  await b.goto(url);

  // Put both into edit mode and focus the rich-text editor.
  for (const p of [a, b]) {
    await p
      .getByRole("button", { name: /^edit$/i })
      .first()
      .click()
      .catch(() => {});
  }
  const editorA = a.locator(".ProseMirror").first();
  const editorB = b.locator(".ProseMirror").first();
  await expect(editorA).toBeVisible();
  await expect(editorB).toBeVisible();

  // Type in A; it should propagate to B over the shared Yjs doc.
  const token = `sync-${Date.now()}`;
  await editorA.click();
  await editorA.type(` ${token}`);
  await expect(editorB).toContainText(token, { timeout: 10_000 });

  await ctxA.close();
  await ctxB.close();
});
