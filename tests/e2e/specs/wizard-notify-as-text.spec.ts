import postgres from "postgres";
import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * #459 — a wizard's notification writes a date & time and a period as their
 * fields read, on the workspace's clock, as a workflow's actions do (B129).
 *
 * It wrote `String(value)`: a meeting at 19:30 on 4 August in a Vancouver
 * workspace was mailed as `2026-08-05T02:30:00.000Z`, and a period as
 * `[object Object]`. The mail log keeps each subject, which is what is read.
 */
const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

async function subjectsSentTo(recipient: string): Promise<string[]> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    const rows = await sql`SELECT subject FROM email_log WHERE recipient = ${recipient}`;
    return rows.map((row) => String(row.subject));
  } finally {
    await sql.end();
  }
}

test("a wizard's notification writes a date and a period as they read, on the workspace's clock", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const zoned = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "America/Vancouver" },
  });
  expect(zoned.status(), await zoned.text()).toBe(200);
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const span = await createField(api, workspaceId, appId, tableId, "startend", "Span");

  const recipient = `notify-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  const base = `/api/workspaces/${workspaceId}/applications/${appId}/wizards`;
  const created = await api.post(base, {
    data: {
      name: "Book a meeting",
      steps: [
        { id: "s1", kind: "create", typeId: tableId, fields: [title.id, when.id, span.id] },
        {
          id: "s2",
          kind: "notify",
          notifyTo: recipient,
          notifySubject: `{{${title.id}}} at {{${when.id}}}, in {{${span.id}}}`,
          notifyBody: "Booked.",
        },
      ],
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const wizardId = ((await created.json()) as { id: string }).id;

  const started = await api.post(`${base}/${wizardId}/runs`, { data: {} });
  expect(started.ok(), await started.text()).toBeTruthy();
  const runId = ((await started.json()) as { id: string }).id;

  const meeting = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: {
        [title.id]: "Stand-up",
        [when.id]: "2026-08-05T02:30:00.000Z", // 19:30 on the 4th in Vancouver
        [span.id]: { start: "2026-08-05T02:30:00.000Z", end: "2026-08-05T03:00:00.000Z" },
      },
    },
  });
  expect(meeting.status(), await meeting.text()).toBe(201);
  const entryId = ((await meeting.json()) as { id: string }).id;

  const recorded = await api.post(`${base}/${wizardId}/runs/${runId}/advance`, {
    data: { stepId: "s1", entryId },
  });
  expect(recorded.ok(), await recorded.text()).toBeTruthy();
  const notified = await api.post(`${base}/${wizardId}/runs/${runId}/advance`, {
    data: { stepId: "s2" },
  });
  expect(notified.ok(), await notified.text()).toBeTruthy();

  expect(await subjectsSentTo(recipient)).toEqual([
    "Stand-up at 2026-08-04 19:30 -07:00, in 2026-08-04 19:30 -07:00 → 2026-08-04 20:00 -07:00",
  ]);
});
