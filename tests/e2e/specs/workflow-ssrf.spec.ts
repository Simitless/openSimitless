import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * R2 — the workflow `webhook` action must not become a probe of the host's
 * own network. A workspace admin configures these, and an AI-drafted
 * workflow can propose one for a human to approve, so "the maker chose it"
 * is not a sufficient answer on a mutualized instance.
 *
 * The evidence is the webhook log: a refused destination is recorded with
 * the reason and no request is made.
 */
test("a workflow webhook aimed at an internal address is refused and logged", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const created = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Probe",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        // The canonical cloud-metadata address: on a hosted platform this is
        // the single most valuable thing an SSRF can reach.
        actions: [{ kind: "webhook", config: { url: "http://169.254.169.254/latest/meta-data/" } }],
      },
    },
  );
  expect(created.status(), await created.text()).toBe(201);

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "trigger me" } },
  });
  expect(entry.status(), await entry.text()).toBe(201);

  // The action runs after the response; poll the log briefly.
  let refusal: { url: string; status: number | null; error: string | null } | undefined;
  for (let attempt = 0; attempt < 20 && !refusal; attempt++) {
    const logs = (await (
      await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/webhook-logs`)
    ).json()) as { url: string; status: number | null; error: string | null }[];
    refusal = logs.find((row) => row.url.includes("169.254.169.254"));
    if (!refusal) await new Promise((resolve) => setTimeout(resolve, 150));
  }

  expect(refusal, "the attempt should be recorded").toBeTruthy();
  // Refused before any request: no HTTP status, and a reason a maker can act on.
  expect(refusal!.status).toBeNull();
  expect(refusal!.error ?? "").toContain("refused");
});
