import { expect, test } from "./fixtures";
import { addMember, createField, freshApp, openTable } from "./helpers";

/**
 * M39 external data connectors — P1 shipped `http-json` with manual-only
 * sync and no e2e coverage at all; this is the first. P2 adds scheduled sync
 * and upsert-by-key, both covered here through the routes; the scheduler's
 * own due-to-fire math and the sync planner's mapping/upsert decisions are
 * pure functions covered by `modules/connectors/scheduler.test.ts` and
 * `sync.test.ts` — what needs a real server is the CRUD/validation surface
 * and the fact that a refused sync never gets recorded as one.
 *
 * A successful fetch is deliberately not exercised here: `assertPublicUrl`
 * refuses loopback/private addresses on principle, so nothing this test
 * controls is a valid destination — the same reason `workflow-ssrf.spec.ts`
 * only proves the webhook action's refusal path, never a real delivery.
 */

function connectorsPath(workspaceId: string, appId: string): string {
  return `/api/workspaces/${workspaceId}/applications/${appId}/connectors`;
}

test("create, list, patch a schedule, and delete a connector", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const email = await createField(api, workspaceId, appId, tableId, "email", "Email");

  const created = await api.post(connectorsPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      kind: "http-json",
      config: { url: "https://api.example.com/data.json", matchFieldId: email.id },
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const connector = (await created.json()) as {
    id: string;
    kind: string;
    config: Record<string, unknown>;
    lastSyncAt: string | null;
  };
  expect(connector.config.matchFieldId).toBe(email.id);
  expect(connector.lastSyncAt).toBeNull();

  const list = (await (
    await api.get(`${connectorsPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string }[];
  expect(list.map((row) => row.id)).toContain(connector.id);

  const patched = await api.patch(`${connectorsPath(workspaceId, appId)}/${connector.id}`, {
    data: { config: { schedule: "0 * * * *" } },
  });
  expect(patched.status(), await patched.text()).toBe(200);
  const patchedBody = (await patched.json()) as { config: Record<string, unknown> };
  // The schedule was added; the earlier config (url, matchFieldId) survives —
  // PATCH merges into the stored config rather than replacing it.
  expect(patchedBody.config).toMatchObject({
    schedule: "0 * * * *",
    matchFieldId: email.id,
    url: "https://api.example.com/data.json",
  });

  // And it can be turned off again.
  const unscheduled = await api.patch(`${connectorsPath(workspaceId, appId)}/${connector.id}`, {
    data: { config: { schedule: null } },
  });
  expect(unscheduled.status(), await unscheduled.text()).toBe(200);

  const deleted = await api.delete(`${connectorsPath(workspaceId, appId)}/${connector.id}`);
  expect(deleted.status()).toBe(204);
  const listAfter = (await (
    await api.get(`${connectorsPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string }[];
  expect(listAfter.map((row) => row.id)).not.toContain(connector.id);
});

test("matchFieldId must belong to this table, and schedule must be a real cron expression", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();

  const other = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "object", name: "Other" },
  });
  const otherTableId = ((await other.json()) as { id: string }).id;
  const foreign = await createField(api, workspaceId, appId, otherTableId, "text", "Foreign");

  const strayMatch = await api.post(connectorsPath(workspaceId, appId), {
    data: { typeId: tableId, kind: "http-json", config: { matchFieldId: foreign.id } },
  });
  expect(strayMatch.status()).toBe(400);
  expect(await strayMatch.text()).toContain("matchFieldId must be a field of this table");

  const badCron = await api.post(connectorsPath(workspaceId, appId), {
    data: { typeId: tableId, kind: "http-json", config: { schedule: "not a cron expression" } },
  });
  expect(badCron.status()).toBe(400);
  expect(await badCron.text()).toContain("schedule must be a valid cron expression");

  // The same checks apply on PATCH, against the connector's own table.
  const created = await (
    await api.post(connectorsPath(workspaceId, appId), {
      data: { typeId: tableId, kind: "http-json", config: {} },
    })
  ).json();
  const badPatch = await api.patch(
    `${connectorsPath(workspaceId, appId)}/${(created as { id: string }).id}`,
    { data: { config: { matchFieldId: foreign.id } } },
  );
  expect(badPatch.status()).toBe(400);
});

test("a sync refused by the SSRF guard fails loudly and is never recorded as a sync", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const created = await (
    await api.post(connectorsPath(workspaceId, appId), {
      data: {
        typeId: tableId,
        kind: "http-json",
        // The canonical cloud-metadata address — never a legitimate source.
        config: { url: "http://169.254.169.254/latest/meta-data/" },
      },
    })
  ).json();
  const connectorId = (created as { id: string }).id;

  const synced = await api.post(`${connectorsPath(workspaceId, appId)}/${connectorId}/sync`);
  expect(synced.status()).toBe(502);
  expect(await synced.text()).toContain("not allowed");

  const list = (await (
    await api.get(`${connectorsPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string; lastSyncAt: string | null }[];
  const row = list.find((candidate) => candidate.id === connectorId)!;
  expect(row.lastSyncAt, "a refused sync must not be recorded as having run").toBeNull();
});

test("the deployment advertises its connector kinds, each with its own config fields", async () => {
  const { api } = await freshApp();
  const response = await api.get("/api/meta/connectors");
  expect(response.ok(), await response.text()).toBeTruthy();
  const kinds = (await response.json()) as {
    kind: string;
    label: string;
    configFields: { key: string; kind: string }[];
  }[];
  expect(kinds.map((connector) => connector.kind).sort()).toEqual([
    "airtable",
    "csv-url",
    "http-json",
    "hubspot",
    "notion",
  ]);
  const airtable = kinds.find((connector) => connector.kind === "airtable")!;
  expect(airtable.configFields.map((field) => field.key)).toEqual(["baseId", "table", "apiKey"]);
  expect(airtable.configFields.find((field) => field.key === "apiKey")?.kind).toBe("secret");
});

/**
 * import-from-competitors: Airtable/Notion need a credential (an API
 * token), unlike http-json/csv-url — `{secret:NAME}` in config is resolved
 * against the workspace credential store just before `fetchRows` runs
 * (`modules/connectors/secrets.ts`), same as enrichment fields. Both
 * outcomes below are provable without a real Airtable/Notion account: an
 * unresolved reference fails before any network call, and a resolved one
 * reaches the (SSRF-refused, on principle — see the module doc comment
 * above) fetch with the placeholder actually substituted.
 */
test("an unresolved {secret:NAME} in a connector's config fails before any fetch", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const created = await (
    await api.post(connectorsPath(workspaceId, appId), {
      data: {
        typeId: tableId,
        kind: "airtable",
        config: { baseId: "appXYZ", table: "Tasks", apiKey: "{secret:MISSING_TOKEN}" },
      },
    })
  ).json();
  const connectorId = (created as { id: string }).id;

  const synced = await api.post(`${connectorsPath(workspaceId, appId)}/${connectorId}/sync`);
  expect(synced.status()).toBe(502);
  expect(await synced.text()).toContain("MISSING_TOKEN");
});

test("a resolved {secret:NAME} substitutes the real value before the SSRF-guarded fetch", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await api.post(`/api/workspaces/${workspaceId}/credentials`, {
    data: { name: "TEST_TOKEN", secret: "169.254.169.254" },
  });
  const created = await (
    await api.post(connectorsPath(workspaceId, appId), {
      data: {
        typeId: tableId,
        kind: "http-json",
        // The secret's value IS the blocked host — proof of substitution:
        // an unresolved placeholder would fail with "unknown credential",
        // not the SSRF guard's "not allowed".
        config: { url: "http://{secret:TEST_TOKEN}/latest/meta-data/" },
      },
    })
  ).json();
  const connectorId = (created as { id: string }).id;

  const synced = await api.post(`${connectorsPath(workspaceId, appId)}/${connectorId}/sync`);
  expect(synced.status()).toBe(502);
  expect(await synced.text()).toContain("not allowed");
});

test("only an admin may create, patch, sync or delete a connector", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const created = await (
    await api.post(connectorsPath(workspaceId, appId), {
      data: { typeId: tableId, kind: "http-json", config: {} },
    })
  ).json();
  const connectorId = (created as { id: string }).id;

  const member = await addMember(api, workspaceId, "member");
  expect(
    (
      await member.api.post(connectorsPath(workspaceId, appId), {
        data: { typeId: tableId, kind: "http-json", config: {} },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await member.api.patch(`${connectorsPath(workspaceId, appId)}/${connectorId}`, {
        data: { config: { schedule: "0 * * * *" } },
      })
    ).status(),
  ).toBe(403);
  expect(
    (await member.api.post(`${connectorsPath(workspaceId, appId)}/${connectorId}/sync`)).status(),
  ).toBe(403);
  expect(
    (await member.api.delete(`${connectorsPath(workspaceId, appId)}/${connectorId}`)).status(),
  ).toBe(403);
});

test("a connector is set to keep both sides in step (B173)", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const email = await createField(api, workspaceId, appId, tableId, "email", "Email");
  const phone = await createField(api, workspaceId, appId, tableId, "tel", "Phone");
  await createField(api, workspaceId, appId, tableId, "objectselect", "Manager");
  await createField(api, workspaceId, appId, tableId, "image", "Photo");
  const base = connectorsPath(workspaceId, appId);
  const add = async (kind: string, config: Record<string, unknown>) => {
    const made = await api.post(base, { data: { typeId: tableId, kind, config } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const airtable = await add("airtable", { baseId: "appX", table: "People", apiKey: "{secret:X}" });
  const csv = await add("csv-url", { url: "https://example.com/a.csv" });

  // A source that can only be read has no such setting.
  const pair = { fieldId: email.id, column: "E-mail", direction: "both" };
  const twoWay = { prefer: "there", fields: [pair] };
  const refused = await api.patch(`${base}/${csv}`, {
    data: { config: { matchFieldId: email.id, twoWay } },
  });
  expect(refused.status()).toBe(400);
  expect(await refused.text()).toContain("only be read");
  // And nothing is kept in step without something to recognise a record by.
  const unmatched = await api.patch(`${base}/${airtable}`, { data: { config: { twoWay } } });
  expect(unmatched.status()).toBe(400);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);
  await page
    .getByRole("button", { name: /schema/i })
    .first()
    .click();
  const setting = page.getByTestId("two-way");
  await expect(setting).toHaveCount(1);
  await setting.getByRole("button", { name: "Keep both sides in step" }).click();
  await expect(setting.getByText("Photo")).toHaveCount(0);
  // A link can travel (B176), but it is not what a record is recognised by.
  await setting.getByLabel("Manager: Which way").selectOption("both");
  await expect(setting.getByLabel("Records are the same").locator("option")).toHaveCount(1);
  await setting.getByLabel("Manager: Which way").selectOption("off");
  await setting.getByLabel("Email: Which way").selectOption("both");
  await setting.getByLabel("Email: Column in the service").fill("E-mail");
  await setting.getByLabel("Phone: Which way").selectOption("out");
  await expect(setting.getByRole("button", { name: "Save" })).toBeDisabled();
  await setting.getByLabel("Records are the same").selectOption({ label: "Email" });
  await setting.getByRole("button", { name: "Save" }).click();
  await expect(setting.getByRole("button", { name: "See what a sync would do" })).toBeVisible();
  await page.screenshot({ path: "test-results/two-way.png", fullPage: true });

  const saved = (await (await api.get(`${base}?typeId=${tableId}`)).json()) as {
    id: string;
    config: Record<string, unknown>;
  }[];
  expect(saved.find((row) => row.id === airtable)?.config).toMatchObject({
    matchFieldId: email.id,
    twoWay: {
      prefer: "there",
      fields: [pair, { fieldId: phone.id, column: "Phone", direction: "out" }],
    },
  });
  await context.close();
});

test("a service's own columns are offered, by the name people know (B174)", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "First name");
  await createField(api, workspaceId, appId, tableId, "text", "Nickname");
  const made = await api.post(connectorsPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      kind: "hubspot",
      config: { objectType: "contacts", apiKey: "{secret:NOT_THERE}" },
    },
  });
  expect(made.status(), await made.text()).toBe(201);
  const { id } = (await made.json()) as { id: string };
  // The list needs the key, so a key that is not there is said so.
  const unread = await api.get(`${connectorsPath(workspaceId, appId)}/${id}/columns`);
  expect(unread.status()).toBe(502);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  // No account to ask, so HubSpot's answer is given here.
  await page.route("**/columns", (route) =>
    route.fulfill({
      json: [
        { name: "firstname", label: "First Name", writable: true },
        { name: "lastname", label: "Last Name", writable: true },
      ],
    }),
  );
  await openTable(page, workspaceId, appId);
  await page
    .getByRole("button", { name: /schema/i })
    .first()
    .click();
  const setting = page.getByTestId("two-way");
  await setting.getByRole("button", { name: "Keep both sides in step" }).click();
  await setting.getByLabel("First name: Which way").selectOption("both");
  await expect(setting.getByLabel("First name: Column in the service")).toHaveValue("firstname");
  await setting.getByLabel("Nickname: Which way").selectOption("in");
  await expect(setting.getByLabel("Nickname: Column in the service")).toHaveValue("Nickname");
  await expect(setting.locator("datalist option")).toHaveCount(2);
  await context.close();
});
