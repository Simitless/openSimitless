import { expect, request as pwRequest, test } from "./fixtures";
import { API_BASE, createField, entryPath, freshApp, proveStepUp } from "./helpers";

/**
 * A name is not markup, on any of the pages the server writes itself.
 *
 * Almost everything a visitor sees is React, which escapes by construction.
 * These are the responses that are not: a document rendered for printing, and
 * the meta page a crawler gets instead of the SPA. Both put a name a maker
 * chose into HTML with a template literal, and an audit found each of them
 * missing an escape somewhere — one that `serverHtml.test.ts` now reads the
 * source for. This is the other half: proof through real HTTP that the value
 * arrives inert.
 *
 * The names below are not decoration. `</title><script>` and `</script><img>`
 * are the two sequences that actually end the element they are inside, which
 * is what an assertion on "does it contain a `<`" would miss.
 */

const anon = () => pwRequest.newContext({ baseURL: API_BASE });

test("a document's title cannot close the element it is put in", async () => {
  const { api, password, workspaceId, appId, tableId } = await freshApp();
  const field = await createField(api, workspaceId, appId, tableId, "text", "Label");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [field.id]: "a value" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entry = (await created.json()) as { id: string };

  const template = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates`,
    {
      data: {
        typeId: tableId,
        name: "</title><script>window.pwned=1</script>",
        body: `<p>{{${field.id}}}</p>`,
      },
    },
  );
  expect(template.ok(), await template.text()).toBeTruthy();
  const { id: templateId } = (await template.json()) as { id: string };

  const rendered = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entry.id}/document/${templateId}`,
  );
  expect(rendered.ok(), await rendered.text()).toBeTruthy();
  const html = await rendered.text();

  // The record's own value is there, so this is a rendered document and not
  // an error page that happens to contain no script.
  expect(html).toContain("a value");
  expect(html).not.toContain("<script>window.pwned");
  expect(html).toContain("&lt;/title&gt;&lt;script&gt;");
  // And if an escape is ever missed, the document still runs no script.
  expect(rendered.headers()["content-security-policy"]).toMatch(/^sandbox /);
  expect(rendered.headers()["x-content-type-options"]).toBe("nosniff");

  // The same template, through the bulk print route, which builds its own
  // page from the same name. Two literals, two escapes — and the second was
  // missing for as long as the first.
  await proveStepUp(api, password);
  const bulk = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/doc-templates/${templateId}/bulk?entryIds=${entry.id}`,
  );
  expect(bulk.ok(), await bulk.text()).toBeTruthy();
  const bulkHtml = await bulk.text();
  expect(bulkHtml).not.toContain("<script>window.pwned");
  expect(bulkHtml).toContain("&lt;/title&gt;&lt;script&gt;");
});

test("an app's name cannot break out of the crawler page's JSON-LD", async () => {
  const { api, workspaceId, appId } = await freshApp();
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: {
      name: "</script><img src=x onerror=window.pwned=1>",
      open: true,
      config: { description: "</script><svg onload=window.pwned=2>" },
    },
  });

  const page = await (await anon()).get(`/open/${workspaceId}/${appId}`);
  expect(page.ok(), await page.text()).toBeTruthy();
  const html = await page.text();

  // A page an anonymous visitor gets, so the name is public by design; what
  // must not be public is the ability to put an element on it.
  expect(html).not.toContain("<img src=x");
  expect(html).not.toContain("<svg onload=");
  // The JSON-LD block is the one that used to end early: `JSON.stringify`
  // leaves `</script>` exactly as it found it. One script element on the
  // page, opened and closed where the server put it.
  expect(html.match(/<script/g)).toHaveLength(1);
  expect(html.match(/<\/script>/g)).toHaveLength(1);
  // And it is still JSON-LD a crawler can read, which is the whole point of
  // the element — escaping that broke the parse would be a different bug.
  const jsonLd = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
  expect(jsonLd).toBeTruthy();
  expect(JSON.parse(jsonLd!).name).toContain("</script>");
});
