import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp, signUp } from "./helpers";

const unique = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * B107 — a workspace's time zone: filled in when the workspace is made, shown
 * and changed in its settings, and the calendar a default of "today" is read
 * in when the record is made with nobody at a screen.
 *
 * A moment is stored as an instant and needs none of this. A `date` is a
 * calendar day with no zone in it, so "today" has an answer only once you say
 * whose, and until now the server's answer was UTC's whoever asked.
 */

/** The calendar date a zone shows at an instant, as YYYY-MM-DD. */
function dateIn(zone: string, at: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/**
 * A zone that is on a different day from UTC *now*, whenever the suite runs.
 *
 * Kiritimati is fourteen hours ahead: from 10:00 UTC it is already tomorrow.
 * Pago Pago is eleven behind: until 11:00 UTC it is still yesterday. One of
 * the two is always a clear hour inside its other day.
 */
function zoneOnAnotherDay(): string {
  return new Date().getUTCHours() >= 10 ? "Pacific/Kiritimati" : "Pacific/Pago_Pago";
}

test("a record made with nobody at a screen is dated by the workspace's calendar", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const item = await createField(api, workspaceId, appId, tableId, "text", "Item");
  const received = await createField(api, workspaceId, appId, tableId, "date", "Received", {
    defaultValue: "today",
  });
  const zone = zoneOnAnotherDay();
  const utcToday = dateIn("UTC", new Date());
  expect(dateIn(zone, new Date())).not.toBe(utcToday);

  const patched = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: zone },
  });
  expect(patched.status(), await patched.text()).toBe(200);

  // No zone on the request: an API client, a webhook, a workflow.
  const before = new Date();
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [item.id]: "Anvil" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const stored = dataOf((await created.json()) as { data: Record<string, unknown> })[received.id];
  // Either side of the request, for a run that crosses the zone's midnight.
  expect([dateIn(zone, before), dateIn(zone, new Date())]).toContain(stored);
  expect(stored).not.toBe(utcToday);

  // Somebody is there, and says where: theirs leads. A person adding a record
  // from Auckland means Auckland's today, whatever the workspace is set to.
  const other = zone === "Pacific/Kiritimati" ? "Pacific/Pago_Pago" : "Pacific/Kiritimati";
  const beforeOther = new Date();
  const fromSomewhere = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [item.id]: "Hammer" } },
    headers: { "x-time-zone": other },
  });
  expect(fromSomewhere.status(), await fromSomewhere.text()).toBe(201);
  const theirs = dataOf((await fromSomewhere.json()) as { data: Record<string, unknown> })[
    received.id
  ];
  expect([dateIn(other, beforeOther), dateIn(other, new Date())]).toContain(theirs);
});

test("a workspace takes the zone of whoever made it, when they say where they are", async () => {
  const { api } = await signUp();
  const make = async (headers?: Record<string, string>) => {
    const response = await api.post("/api/workspaces", {
      data: { name: unique("WS") },
      headers,
    });
    expect(response.status(), await response.text()).toBe(201);
    return (await response.json()) as { id: string; settings: { defaultZone?: string } | null };
  };

  expect((await make({ "x-time-zone": "Asia/Tokyo" })).settings?.defaultZone).toBe("Asia/Tokyo");
  // Nobody said: it stays unset, which reads as UTC. Not guessed from the
  // server's own zone, which is where the machine is and not where they are.
  expect((await make()).settings?.defaultZone).toBeUndefined();
  // A zone that is not one is not stored for somebody to trip over later.
  expect(
    (await make({ "x-time-zone": "Mars/Olympus_Mons" })).settings?.defaultZone,
  ).toBeUndefined();
});

test("a workspace made in the browser shows its zone in settings, and an owner can change it", async ({
  browser,
}) => {
  const { api } = await signUp();
  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: "Asia/Tokyo",
  });
  const page = await context.newPage();
  await page.goto("/");
  const name = unique("Kiln");
  await page.getByPlaceholder("New workspace name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name }).click();
  await expect(page).toHaveURL(/\/w\/[^/]+/);
  const workspaceId = (
    (await (await api.get("/api/workspaces")).json()) as { id: string; name: string }[]
  ).find((workspace) => workspace.name === name)?.id;
  expect(workspaceId).toBeTruthy();

  // It is with the default language, in a section that starts closed.
  const zone = page.getByTestId("workspace-zone");
  // The whole of the status line, exactly. "Saved" alone is also in the hint
  // under the picker ("a saved rule"), which is on screen before anything has
  // been saved: the check passed on the hint, and the reload after it could
  // run ahead of the save it was meant to wait for.
  const saved = page.getByText("Saved.", { exact: true });
  const openProfile = () => page.getByRole("button", { name: /Profile/ }).click();
  await page.goto(`/w/${workspaceId}/settings`);
  await openProfile();
  await expect(zone).toHaveValue("Asia/Tokyo");

  await zone.selectOption("Europe/Paris");
  // Somewhere else is set, so the way back to one's own is offered.
  await expect(page.getByTestId("workspace-zone-mine")).toContainText("Asia/Tokyo");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(saved).toBeVisible();
  await page.reload();
  await openProfile();
  await expect(zone).toHaveValue("Europe/Paris");

  // Cleared, it says what that means rather than showing an empty box.
  await zone.selectOption("");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(saved).toBeVisible();
  await page.reload();
  await openProfile();
  await expect(zone).toHaveValue("");
  await expect(zone.locator("option:checked")).toContainText("UTC");

  // And one press puts it where this person is.
  await page.getByTestId("workspace-zone-mine").click();
  await expect(zone).toHaveValue("Asia/Tokyo");
  await expect(page.getByTestId("workspace-zone-mine")).toHaveCount(0);

  await context.close();
});
