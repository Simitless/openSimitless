import { expect, test } from "./fixtures";
import { strToU8, zipSync } from "fflate";
import { createWorkspace, dataOf, entryPath, signUp } from "./helpers";

/**
 * COMMERCIAL.md §2bis win-back — importing a Simitless v1 export.
 *
 * `legacyImport.test.ts` proves the conversion; what only an end-to-end run can
 * prove is the part that has no pure function in it: that a real archive is
 * read, that the app it produces is one this build can actually serve, and that
 * the records land where their fields expect them — which is the storage-key
 * translation, the one step the converter deliberately does not do.
 */

interface LegacyTypeFixture {
  _id: string;
  as: string;
  name: string;
  sub?: string[];
  prts?: string[];
  order?: number;
  req?: boolean;
}

const TYPES: LegacyTypeFixture[] = [
  {
    _id: "tYqcv3nMJhZk4wR2s",
    as: "cards",
    name: "Members",
    sub: ["fName01", "fJoined2", "tDues003"],
    order: 0,
  },
  { _id: "fName01", as: "text", name: "Name", prts: ["tYqcv3nMJhZk4wR2s"], req: true, order: 1 },
  { _id: "fJoined2", as: "date", name: "Joined", prts: ["tYqcv3nMJhZk4wR2s"], order: 2 },
  {
    _id: "tDues003",
    as: "table",
    name: "Dues",
    sub: ["fAmount4"],
    prts: ["tYqcv3nMJhZk4wR2s"],
    order: 3,
  },
  { _id: "fAmount4", as: "money", name: "Amount", prts: ["tDues003"], order: 1 },
];

/** A `*.simitless.zip` as the legacy exporter writes one. */
function legacyArchive(): Buffer {
  const structure = {
    meta: { editor: "Simitless", typesObjectsList: ["tYqcv3nMJhZk4wR2s", "tDues003"] },
    application: { _id: "aLegacyApp01", name: "Chorale du village", desc: "Ten years of it" },
    types: TYPES,
  };
  const members = [
    {
      _id: "rMember00001",
      fName01: "Ada Lovelace",
      fJoined2: "2015-09-01T00:00:00.000Z",
      tDues003: ["rDue000000001"],
      on: "2015-09-01T08:30:00.000Z",
    },
    { _id: "rMember00002", fName01: "Grace Hopper", on: "2016-01-04T09:00:00.000Z" },
  ];
  const dues = [{ _id: "rDue000000001", fAmount4: 42.5 }];
  return Buffer.from(
    zipSync({
      "structure.json": strToU8(JSON.stringify(structure)),
      "data/tYqcv3nMJhZk4wR2s.json": strToU8(JSON.stringify(members)),
      "data/tDues003.json": strToU8(JSON.stringify(dues)),
    }),
  );
}

test("a v1 archive becomes a working app, records and all", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);

  const response = await api.post(
    `/api/workspaces/${workspace.id}/applications/import/simitless-v1`,
    {
      multipart: {
        file: {
          name: "chorale.simitless.zip",
          mimeType: "application/zip",
          buffer: legacyArchive(),
        },
      },
    },
  );
  expect(response.status(), await response.text()).toBe(201);
  const created = (await response.json()) as {
    id: string;
    name: string;
    report: { tables: number; fields: number; records: number };
  };
  expect(created.name).toBe("Chorale du village");
  expect(created.report).toMatchObject({ tables: 2, fields: 3, records: 3 });

  // The app this build serves, not the one the converter imagined: read the
  // schema back through the ordinary route.
  const typesResponse = await api.get(
    `/api/workspaces/${workspace.id}/applications/${created.id}/types`,
  );
  expect(typesResponse.ok()).toBeTruthy();
  const types = (await typesResponse.json()) as {
    id: string;
    name: string;
    kind: string;
    parentId: string | null;
  }[];
  const members = types.find((type) => type.name === "Members");
  const dues = types.find((type) => type.name === "Dues");
  expect(members?.kind).toBe("object");
  expect(dues?.parentId, "a sub-table stays inside its parent").toBe(members?.id);
  // Legacy ids belong to another database and must not survive the crossing.
  expect(members?.id).not.toBe("tYqcv3nMJhZk4wR2s");

  // The records, read the way the table screen reads them — which is what
  // proves the storage-key translation, since a mis-keyed value comes back
  // as an empty cell rather than an error.
  const entriesResponse = await api.get(
    `${entryPath(workspace.id, created.id)}?typeId=${members?.id}`,
  );
  expect(entriesResponse.ok(), await entriesResponse.text()).toBeTruthy();
  const rows = (await entriesResponse.json()) as { id: string; data: Record<string, unknown> }[];
  expect(rows).toHaveLength(2);
  const nameField = types.find((type) => type.name === "Name");
  // `dataOf` unwraps the M62 cell envelope the wire carries.
  const names = rows.map((row) => dataOf(row)[nameField?.id ?? ""]);
  expect(names.sort()).toEqual(["Ada Lovelace", "Grace Hopper"]);

  const joinedField = types.find((type) => type.name === "Joined");
  const ada = rows.find((row) => dataOf(row)[nameField?.id ?? ""] === "Ada Lovelace");
  expect(dataOf(ada ?? { data: {} })[joinedField?.id ?? ""]).toBe("2015-09-01");

  // The sub-record found its parent, which in v1 was an array on the parent.
  const duesResponse = await api.get(
    `${entryPath(workspace.id, created.id)}?typeId=${dues?.id}&parentId=${ada?.id}`,
  );
  expect(duesResponse.ok(), await duesResponse.text()).toBeTruthy();
  const dueRows = (await duesResponse.json()) as { data: Record<string, unknown> }[];
  expect(dueRows).toHaveLength(1);
  const amountField = types.find((type) => type.name === "Amount");
  expect(dataOf(dueRows[0] ?? { data: {} })[amountField?.id ?? ""]).toBe(42.5);
});

test("a table's v1 display kind arrives as its default perspective", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const response = await api.post(
    `/api/workspaces/${workspace.id}/applications/import/simitless-v1`,
    {
      multipart: {
        file: { name: "x.zip", mimeType: "application/zip", buffer: legacyArchive() },
      },
    },
  );
  const created = (await response.json()) as { id: string };
  const types = (await (
    await api.get(`/api/workspaces/${workspace.id}/applications/${created.id}/types`)
  ).json()) as { id: string; name: string }[];
  const members = types.find((type) => type.name === "Members");
  const perspectives = (await (
    await api.get(
      `/api/workspaces/${workspace.id}/applications/${created.id}/perspectives?typeId=${members?.id}`,
    )
  ).json()) as { viewKind: string; isDefault: boolean }[];
  const fallback = perspectives.find((perspective) => perspective.isDefault);
  expect(fallback?.viewKind, "v1 kept the display on the table; we keep it here").toBe("cards");
});

test("a structure.json on its own is accepted, and says it brought no records", async () => {
  // Somebody who unzipped the export to look at it should not have to re-zip
  // it, and a schema with no data is still most of what they came back for.
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const structure = {
    application: { _id: "aLegacyApp01", name: "Structure only" },
    types: TYPES,
  };
  const response = await api.post(
    `/api/workspaces/${workspace.id}/applications/import/simitless-v1`,
    {
      multipart: {
        file: {
          name: "structure.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(structure)),
        },
      },
    },
  );
  expect(response.status(), await response.text()).toBe(201);
  const created = (await response.json()) as { report: { tables: number; records: number } };
  expect(created.report.tables).toBe(2);
  expect(created.report.records).toBe(0);
});

test("something that is not an export is refused, and said so", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const response = await api.post(
    `/api/workspaces/${workspace.id}/applications/import/simitless-v1`,
    {
      multipart: {
        file: {
          name: "holiday.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("not an export at all"),
        },
      },
    },
  );
  expect(response.status()).toBe(400);
  expect((await response.json()) as { error: string }).toHaveProperty("error");
});

test("what could not be carried is named in the response", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const structure = {
    application: { _id: "aLegacyApp01", name: "Gaps" },
    types: [
      ...TYPES,
      { _id: "fPhoto005", as: "image", name: "Photo", prts: ["tYqcv3nMJhZk4wR2s"] },
      { _id: "fOwner006", as: "userselect", name: "Owner", prts: ["tYqcv3nMJhZk4wR2s"] },
    ],
  };
  const members = [
    {
      _id: "rMember00001",
      fName01: "Ada Lovelace",
      fPhoto005: { key: "old/ada.jpg", name: "ada.jpg" },
      fOwner006: "legacyUser000001",
    },
  ];
  const response = await api.post(
    `/api/workspaces/${workspace.id}/applications/import/simitless-v1`,
    {
      multipart: {
        file: {
          name: "gaps.zip",
          mimeType: "application/zip",
          buffer: Buffer.from(
            zipSync({
              "structure.json": strToU8(JSON.stringify(structure)),
              "data/tYqcv3nMJhZk4wR2s.json": strToU8(JSON.stringify(members)),
            }),
          ),
        },
      },
    },
  );
  expect(response.status(), await response.text()).toBe(201);
  const created = (await response.json()) as {
    report: { skipped: { kind: string; detail: string; count: number }[] };
  };
  const kinds = created.report.skipped.map((skip) => skip.kind);
  expect(kinds, "attachments are a P2, and the person has to be told").toContain("file-values");
  expect(kinds).toContain("user-references");
  for (const skip of created.report.skipped) expect(skip.detail.length).toBeGreaterThan(10);
});

test("an export's values meet the same field plugins a typed value does", async () => {
  // The archive is somebody else's file. It used to be inserted without the
  // plugins' normalize/validate, so rich text with a handler in it was stored
  // as-is and ran on every public page that showed it.
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const structure = {
    application: { _id: "aLegacyApp01", name: "Hostile" },
    types: [
      { _id: "tYqcv3nMJhZk4wR2s", as: "table", name: "Notes", sub: ["fBody0001", "fSite0002"] },
      { _id: "fBody0001", as: "richtext", name: "Body", prts: ["tYqcv3nMJhZk4wR2s"] },
      { _id: "fSite0002", as: "url", name: "Site", prts: ["tYqcv3nMJhZk4wR2s"] },
    ],
  };
  const notes = [
    {
      _id: "rNote0000001",
      fBody0001: '<p>hello</p><img src=x onerror="alert(1)">',
      fSite0002: "javascript:alert(1)",
    },
  ];
  const response = await api.post(
    `/api/workspaces/${workspace.id}/applications/import/simitless-v1`,
    {
      multipart: {
        file: {
          name: "hostile.zip",
          mimeType: "application/zip",
          buffer: Buffer.from(
            zipSync({
              "structure.json": strToU8(JSON.stringify(structure)),
              "data/tYqcv3nMJhZk4wR2s.json": strToU8(JSON.stringify(notes)),
            }),
          ),
        },
      },
    },
  );
  expect(response.status(), await response.text()).toBe(201);
  const created = (await response.json()) as {
    id: string;
    report: { skipped: { kind: string; count: number }[] };
  };
  expect(created.report.skipped.find((skip) => skip.kind === "unreadable-values")?.count).toBe(1);

  const types = (await (
    await api.get(`/api/workspaces/${workspace.id}/applications/${created.id}/types`)
  ).json()) as { id: string; name: string }[];
  const table = types.find((type) => type.name === "Notes");
  const body = types.find((type) => type.name === "Body");
  const site = types.find((type) => type.name === "Site");
  const rows = (await (
    await api.get(`${entryPath(workspace.id, created.id)}?typeId=${table?.id}`)
  ).json()) as { data: Record<string, unknown> }[];
  expect(rows).toHaveLength(1);
  const data = dataOf(rows[0] ?? { data: {} });
  expect(data[body?.id ?? ""]).toBe("<p>hello</p>");
  expect(data[site?.id ?? ""]).toBeUndefined();
});
