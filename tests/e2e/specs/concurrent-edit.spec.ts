import { expect, request as pwRequest, test } from "./fixtures";
import {
  API_BASE,
  addMember,
  createField,
  createTable,
  dataOf,
  entryPath,
  freshApp,
  markEmailVerified,
  oneEntryPath,
} from "./helpers";

/**
 * Edits to one record that arrive at the same moment (B93).
 *
 * An edit says which fields it changes, and the server merges them into the
 * record. Autosave (B82) leans on that: two people in one record each send
 * the field they touched, and both are kept. That is only true if the merge
 * is against the record as it is when the write lands, not as it was when the
 * request arrived — and for the few milliseconds in between, it was not. Two
 * edits that overlapped each wrote back the other's field as they had read
 * it, and the later one won entirely.
 *
 * `autosave.spec.ts` has the two-people case in a browser, where the overlap
 * happens about one run in a thousand. Here it is made to happen.
 */

test("edits to different fields of one record, sent at once, are all kept", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const names = ["Title", "Owner", "Room", "Phone", "Notes", "Status", "Colour", "Size"];
  const fields = [];
  for (const name of names) {
    fields.push(await createField(api, workspaceId, appId, tableId, "text", name));
  }
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: Object.fromEntries(fields.map((field) => [field.id, "before"])),
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const record = oneEntryPath(workspaceId, appId, tableId, id);

  // Several rounds: one overlap is likely, not certain, and the point is
  // that none of them loses anything.
  for (let round = 0; round < 5; round += 1) {
    const answers = await Promise.all(
      fields.map((field) =>
        api.patch(record, { data: { data: { [field.id]: `round ${round}` } } }),
      ),
    );
    for (const answer of answers) expect(answer.status(), await answer.text()).toBe(200);

    // The one-record endpoint wraps the row with what its cells refer to.
    const body = (await (await api.get(record)).json()) as {
      entry: { data: Record<string, unknown> };
    };
    const stored = dataOf(body.entry);
    expect(stored, `round ${round}`).toEqual(
      Object.fromEntries(fields.map((field) => [field.id, `round ${round}`])),
    );
  }
});

/**
 * The other ways a record is rewritten (B95). Each of them read the record,
 * merged in memory and wrote all of it back, exactly as the edit route did —
 * so each could take back an edit that landed in between. Every test below
 * sends ordinary edits to a record while the other writer is at work on it,
 * and asks for everything to still be there.
 */

type Api = Awaited<ReturnType<typeof freshApp>>["api"];

/** One record with `count` text fields, all holding "before". */
async function recordWithFields(count: number) {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const fields = [];
  for (let index = 0; index < count; index += 1) {
    fields.push(await createField(api, workspaceId, appId, tableId, "text", `Field ${index + 1}`));
  }
  return { ...app, fields };
}

async function storedData(api: Api, path: string): Promise<Record<string, unknown>> {
  const body = (await (await api.get(path)).json()) as {
    entry: { data: Record<string, unknown> };
  };
  return dataOf(body.entry);
}

/** One PATCH per field, all sent now; each must answer 200. */
function editEach(api: Api, path: string, fields: { id: string }[], value: string) {
  return fields.map(async (field) => {
    const answer = await api.patch(path, { data: { data: { [field.id]: value } } });
    expect(answer.status(), await answer.text()).toBe(200);
  });
}

async function eventually<T>(read: () => Promise<T | undefined>, message: string): Promise<T> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const value = await read();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(message);
}

test("a bulk update and edits to the same record, sent at once, are all kept", async () => {
  const { api, workspaceId, appId, tableId, fields } = await recordWithFields(4);
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  const { id } = (await created.json()) as { id: string };
  const record = oneEntryPath(workspaceId, appId, tableId, id);

  for (let round = 0; round < 5; round += 1) {
    const value = `round ${round}`;
    const bulk = api.post(`${entryPath(workspaceId, appId)}/bulk-update`, {
      data: { typeId: tableId, ids: [id], data: { [status.id]: value } },
    });
    await Promise.all([bulk, ...editEach(api, record, fields, value)]);
    expect(await (await bulk).json()).toMatchObject({ updated: 1, failed: 0 });

    expect(await storedData(api, record), value).toEqual({
      [status.id]: value,
      ...Object.fromEntries(fields.map((field) => [field.id, value])),
    });
  }
});

test("votes cast while a record is being edited keep the edits, and count every vote", async () => {
  const { api, workspaceId, appId, tableId, fields } = await recordWithFields(3);
  const votes = await createField(api, workspaceId, appId, tableId, "cumulvote", "Votes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  const { id } = (await created.json()) as { id: string };
  const record = oneEntryPath(workspaceId, appId, tableId, id);
  const voters = [];
  for (let index = 0; index < 4; index += 1) {
    voters.push(await addMember(api, workspaceId, "member"));
  }

  // Everybody votes up, then everybody down, then up again: a tally written
  // from a stale read shows as a count that is short.
  for (const [round, vote] of [1, -1, 1].entries()) {
    const value = `round ${round}`;
    const cast = voters.map(async (voter) => {
      const answer = await voter.api.put(
        `${entryPath(workspaceId, appId)}/${id}/votes/${votes.id}?typeId=${tableId}`,
        { data: { value: vote } },
      );
      expect(answer.ok(), await answer.text()).toBeTruthy();
    });
    await Promise.all([...cast, ...editEach(api, record, fields, value)]);

    expect(await storedData(api, record), value).toEqual({
      [votes.id]: vote * voters.length,
      ...Object.fromEntries(fields.map((field) => [field.id, value])),
    });
  }
});

test("an inbound webhook updating a record and edits to it, sent at once, are all kept", async () => {
  const { api, workspaceId, appId, tableId, fields } = await recordWithFields(4);
  const email = await createField(api, workspaceId, appId, tableId, "email", "Email");
  const plan = await createField(api, workspaceId, appId, tableId, "text", "Plan");
  const minted = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/inbound-hook`,
    { data: { map: { email: email.id, plan: plan.id }, matchFieldId: email.id } },
  );
  expect(minted.status(), await minted.text()).toBe(201);
  const { url } = (await minted.json()) as { url: string };
  const external = await pwRequest.newContext({ baseURL: API_BASE });

  const first = await external.post(url, { data: { email: "ada@example.com", plan: "free" } });
  expect(first.status(), await first.text()).toBe(201);
  const listed = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string }[];
  const record = oneEntryPath(workspaceId, appId, tableId, listed[0]!.id);

  for (let round = 0; round < 5; round += 1) {
    const value = `round ${round}`;
    const hook = external.post(url, { data: { email: "ada@example.com", plan: value } });
    await Promise.all([hook, ...editEach(api, record, fields, value)]);
    expect((await hook).status()).toBe(200);

    expect(await storedData(api, record), value).toEqual({
      [email.id]: "ada@example.com",
      [plan.id]: value,
      ...Object.fromEntries(fields.map((field) => [field.id, value])),
    });
  }
});

test("a workflow's update does not take back edits made while it was running", async () => {
  const { api, workspaceId, appId, tableId, fields } = await recordWithFields(3);
  const stage = await createField(api, workspaceId, appId, tableId, "text", "Stage");
  const log = await createTable(api, workspaceId, appId, "Audit log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  // Twenty writes to another table first, so the run is still going when the
  // edits arrive — as it is whenever a step calls out to something slow. The
  // update at the end is the step under test.
  const busywork = Array.from({ length: 20 }, (_, index) => ({
    kind: "createEntry",
    config: { typeId: log.id, data: { [note.id]: `step ${index}` } },
  }));
  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Mark seen, slowly",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        actions: [...busywork, { kind: "updateEntry", config: { data: { [stage.id]: "seen" } } }],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  for (let round = 0; round < 4; round += 1) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [stage.id]: "new" } },
    });
    const { id } = (await created.json()) as { id: string };
    const record = oneEntryPath(workspaceId, appId, tableId, id);
    // The run started when the record was created and holds the record as it
    // was then.
    await Promise.all(editEach(api, record, fields, "edited"));

    await eventually(
      async () => ((await storedData(api, record))[stage.id] === "seen" ? true : undefined),
      "the workflow should have marked the record seen",
    );
    expect(await storedData(api, record), `record ${round}`).toEqual({
      [stage.id]: "seen",
      ...Object.fromEntries(fields.map((field) => [field.id, "edited"])),
    });
  }
});

test("a recalculation of dependent records does not take back edits made to them", async () => {
  const { api, workspaceId, appId, tableId, fields } = await recordWithFields(2);
  const customers = await createTable(api, workspaceId, appId, "Customers");
  const customerName = await createField(api, workspaceId, appId, customers.id, "text", "Name");
  const customer = await createField(api, workspaceId, appId, tableId, "objectselect", "Customer", {
    targetTypeId: customers.id,
  });
  const billedTo = await createField(api, workspaceId, appId, tableId, "calculation", "Billed to", {
    formula: `ref("${customer.id}","${customerName.id}")`,
  });

  const made = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: customers.id, data: { [customerName.id]: "Acme" } },
  });
  const customerId = ((await made.json()) as { id: string }).id;
  const customerPath = oneEntryPath(workspaceId, appId, customers.id, customerId);
  const orders: string[] = [];
  for (let index = 0; index < 20; index += 1) {
    const order = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [customer.id]: customerId } },
    });
    expect(order.status(), await order.text()).toBe(201);
    orders.push(
      oneEntryPath(workspaceId, appId, tableId, ((await order.json()) as { id: string }).id),
    );
  }

  for (let round = 0; round < 3; round += 1) {
    const value = `round ${round}`;
    // Renaming the customer sends a recalculation through all twenty orders,
    // in the background, while each of them is being edited.
    const rename = api.patch(customerPath, { data: { data: { [customerName.id]: value } } });
    await Promise.all([rename, ...orders.flatMap((order) => editEach(api, order, fields, value))]);

    for (const order of orders) {
      const settled = await eventually(async () => {
        const data = await storedData(api, order);
        return data[billedTo.id] === value ? data : undefined;
      }, `an order should have been recalculated for ${value}`);
      expect(settled, value).toMatchObject(
        Object.fromEntries(fields.map((field) => [field.id, value])),
      );
    }
  }
});

test("a customer's edit in the portal and a member's edit, sent at once, are both kept", async () => {
  const { api, workspaceId, appId, tableId, fields } = await recordWithFields(4);
  const enabled = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true } },
  });
  expect(enabled.ok(), await enabled.text()).toBeTruthy();
  const exposed = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { portal: true } } },
  );
  expect(exposed.ok(), await exposed.text()).toBeTruthy();

  const portal = `/api/portal/${workspaceId}/${appId}`;
  const customer = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Origin: "http://localhost:5173" },
  });
  const email = `portal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const signedUp = await customer.post(`${portal}/signup`, {
    data: { name: "Customer", email, password: "a-strong-password-1" },
  });
  expect(signedUp.status(), await signedUp.text()).toBe(201);
  await markEmailVerified(email);

  const [theirs, ...ours] = fields;
  const created = await customer.post(`${portal}/entries`, {
    data: { typeId: tableId, data: { [theirs!.id]: "before" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const record = oneEntryPath(workspaceId, appId, tableId, id);

  for (let round = 0; round < 5; round += 1) {
    const value = `round ${round}`;
    const fromPortal = customer.patch(`${portal}/entries/${id}?typeId=${tableId}`, {
      data: { data: { [theirs!.id]: value } },
    });
    await Promise.all([fromPortal, ...editEach(api, record, ours, value)]);
    expect((await fromPortal).status(), await (await fromPortal).text()).toBe(200);

    expect(await storedData(api, record), value).toEqual(
      Object.fromEntries(fields.map((field) => [field.id, value])),
    );
  }
});
