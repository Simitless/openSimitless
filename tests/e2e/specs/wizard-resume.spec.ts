import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * M57 P2 — resume from the runs list: cancel keeps the journal position and
 * a cancelled run can be re-activated and finished; done runs cannot.
 */

function wizardsPath(workspaceId: string, appId: string): string {
  return `/api/workspaces/${workspaceId}/applications/${appId}/wizards`;
}

test("cancel → resume → finish, with the runs list tracking every state", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const created = await api.post(wizardsPath(workspaceId, appId), {
    data: {
      name: "Resumable",
      steps: [
        { id: "s1", kind: "create", typeId: tableId, fields: [name.id] },
        { id: "s2", kind: "create", typeId: tableId, fields: [name.id] },
      ],
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const wizard = (await created.json()) as { id: string };
  const base = `${wizardsPath(workspaceId, appId)}/${wizard.id}`;

  // Start, complete step 1, cancel.
  const run = (await (await api.post(`${base}/runs`, { data: {} })).json()) as { id: string };
  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  const entryId = ((await entry.json()) as { id: string }).id;
  await api.post(`${base}/runs/${run.id}/advance`, { data: { stepId: "s1", entryId } });
  const cancelled = await api.post(`${base}/runs/${run.id}/cancel`, { data: {} });
  expect(cancelled.ok(), await cancelled.text()).toBeTruthy();

  // The runs list keeps the position under the cancelled status.
  const listed = (await (await api.get(`${base}/runs`)).json()) as {
    id: string;
    status: string;
    currentStep: number;
  }[];
  const mine = listed.find((candidate) => candidate.id === run.id);
  expect(mine).toMatchObject({ status: "cancelled", currentStep: 1 });

  // A cancelled run refuses advance, resumes, then advances to done.
  const refused = await api.post(`${base}/runs/${run.id}/advance`, {
    data: { stepId: "s2", entryId },
  });
  expect(refused.status()).toBe(409);
  const resumed = await api.post(`${base}/runs/${run.id}/resume`, { data: {} });
  expect(resumed.ok(), await resumed.text()).toBeTruthy();
  expect(((await resumed.json()) as { status: string }).status).toBe("active");

  const entry2 = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Grace" } },
  });
  const finished = await api.post(`${base}/runs/${run.id}/advance`, {
    data: { stepId: "s2", entryId: ((await entry2.json()) as { id: string }).id },
  });
  expect(finished.ok(), await finished.text()).toBeTruthy();
  expect(((await finished.json()) as { status: string }).status).toBe("done");

  // Done runs cannot be resumed; viewers cannot resume anything.
  expect((await api.post(`${base}/runs/${run.id}/resume`, { data: {} })).status()).toBe(404);
  const viewer = await addMember(api, workspaceId, "viewer");
  expect(
    (await viewer.api.post(`${base}/runs/${run.id}/resume`, { data: {} })).status(),
  ).toBe(403);
});
