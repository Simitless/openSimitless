import { readFileSync } from "node:fs";
import { type APIRequestContext, expect, request as pwRequest, test } from "@playwright/test";
import { parse as parseYaml } from "yaml";
import { API_BASE, dataOf, signUp } from "./helpers";

/**
 * The `build-with-simitless` skill, walked exactly as written.
 *
 * That skill is shipped to people who will run it against their own instance
 * with nothing but a token and its own text, so every claim in it is a promise
 * this API has to keep — the auth header, the endpoints, the definition format,
 * the config shapes for the kinds that have one, and the shape of a record on
 * the way in. Documentation nobody executes rots quietly; this is the copy that
 * fails loudly.
 *
 * Deliberately over a **personal API token on a cookie-less context**, which is
 * the path a reader of the skill is on. Every other spec here rides a session,
 * so nothing else would notice if bearer auth broke.
 */

/** The definition from the skill, extended to exercise every documented config. */
const DEFINITION = {
  version: 1,
  name: "Chorale du village",
  icon: "🎵",
  types: [
    { id: "t1", parentId: null, kind: "object", name: "Adhérents", config: {}, sortOrder: 0 },
    {
      id: "f1",
      parentId: "t1",
      kind: "text",
      name: "Nom",
      config: { required: true },
      sortOrder: 0,
    },
    { id: "f2", parentId: "t1", kind: "email", name: "E-mail", config: {}, sortOrder: 1 },
    {
      id: "f5",
      parentId: "t1",
      kind: "namedselect",
      name: "Pupitre",
      // The pipe form. An array of {value,label} objects is refused — which is
      // what the generation prompt used to tell models to emit.
      config: { options: ["s | Soprano", "a | Alto", "t | Ténor", "b | Basse"] },
      sortOrder: 2,
    },
    { id: "t2", parentId: "t1", kind: "object", name: "Cotisations", config: {}, sortOrder: 3 },
    { id: "f3", parentId: "t2", kind: "money", name: "Montant", config: {}, sortOrder: 0 },
    { id: "f4", parentId: "t2", kind: "date", name: "Payée le", config: {}, sortOrder: 1 },
    {
      id: "f6",
      parentId: "t2",
      kind: "calculation",
      name: "Avec TVA",
      config: { formula: "round({{f3}} * 1.2, 2)" },
      sortOrder: 2,
    },
    { id: "t3", parentId: null, kind: "object", name: "Concerts", config: {}, sortOrder: 4 },
    { id: "f7", parentId: "t3", kind: "text", name: "Lieu", config: {}, sortOrder: 0 },
    {
      id: "f8",
      parentId: "t3",
      kind: "multiselect",
      name: "Chanteurs",
      config: { targetTypeId: "t1" },
      sortOrder: 1,
    },
  ],
  perspectives: [
    {
      id: "p1",
      typeId: "t1",
      name: "Par pupitre",
      viewKind: "kanbanlist",
      config: {},
      isDefault: true,
      isShared: true,
      sortOrder: 0,
    },
  ],
};

interface TypeRow {
  id: string;
  name: string;
  kind: string;
  parentId: string | null;
  config: Record<string, unknown>;
}

/** A context carrying only the bearer token — no cookie to fall back on. */
async function tokenContext(): Promise<{ api: APIRequestContext; token: string }> {
  const { api: session } = await signUp();
  const created = await session.post("/api/me/tokens", { data: { name: "skill walkthrough" } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { token } = (await created.json()) as { token: string };
  expect(token, "the skill tells people to look for sim_…").toMatch(/^sim_/);
  const api = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  return { api, token };
}

test("the whole walkthrough works with nothing but a token", async () => {
  const { api } = await tokenContext();

  // "Learn this instance's vocabulary before designing anything."
  const kinds = await api.get("/api/meta/field-types");
  expect(kinds.ok(), "GET /meta/field-types is the first call the skill makes").toBeTruthy();
  const vocabulary = ((await kinds.json()) as { kind: string }[]).map((row) => row.kind);
  for (const named of [
    "text",
    "email",
    "money",
    "date",
    "namedselect",
    "multiselect",
    "calculation",
  ])
    expect(vocabulary, `the skill names ${named} in its shortlist`).toContain(named);

  // "If a workspace does not exist yet…"
  const stamp = Date.now();
  const workspace = await api.post("/api/workspaces", {
    data: { name: `Chorale ${stamp}`, slug: `chorale-${stamp}` },
  });
  expect(workspace.status(), await workspace.text()).toBe(201);
  const ws = (await workspace.json()) as { id: string };

  // "Build it in one call."
  const imported = await api.post(`/api/workspaces/${ws.id}/applications/import`, {
    data: DEFINITION,
  });
  expect(imported.status(), await imported.text()).toBe(201);
  const app = (await imported.json()) as { id: string; name: string };
  expect(app.name).toBe("Chorale du village");

  // "read the schema back rather than guessing"
  const schema = await api.get(`/api/workspaces/${ws.id}/applications/${app.id}/types`);
  expect(schema.ok()).toBeTruthy();
  const types = (await schema.json()) as TypeRow[];
  const byName = (name: string) => types.find((type) => type.name === name);

  const members = byName("Adhérents");
  const dues = byName("Cotisations");
  const concerts = byName("Concerts");
  expect(members?.kind, 'kind "object" is a table').toBe("object");
  expect(dues?.parentId, "an object inside an object is a sub-table").toBe(members?.id);
  expect(byName("Nom")?.parentId, "a field's parentId is its table").toBe(members?.id);
  expect(concerts?.parentId, "parentId null is a top-level table").toBeNull();

  // Placeholder ids are remapped, and every reference to them with it — the
  // claim the skill rests its whole "one call" story on.
  expect(members?.id).toMatch(/^typ_/);
  expect(byName("Chanteurs")?.config.targetTypeId, "a relation points at the real table").toBe(
    members?.id,
  );
  expect(
    String(byName("Avec TVA")?.config.formula),
    "a formula's {{token}} is remapped like any other id",
  ).toContain(String(byName("Montant")?.id));

  // The config shapes the reference file documents survived the round trip.
  expect(byName("Nom")?.config.required).toBe(true);
  expect(byName("Pupitre")?.config.options).toEqual([
    "s | Soprano",
    "a | Alto",
    "t | Ténor",
    "b | Basse",
  ]);

  // "Set one when the data has an obvious shape."
  const perspectives = await api.get(
    `/api/workspaces/${ws.id}/applications/${app.id}/perspectives?typeId=${members?.id}`,
  );
  const views = (await perspectives.json()) as { viewKind: string; isDefault: boolean }[];
  expect(views.find((view) => view.isDefault)?.viewKind).toBe("kanbanlist");

  // "Put something in it" — data keyed by real field id.
  const entries = `/api/workspaces/${ws.id}/applications/${app.id}/entries`;
  const ada = await api.post(entries, {
    data: {
      typeId: members?.id,
      data: {
        [String(byName("Nom")?.id)]: "Ada Lovelace",
        [String(byName("E-mail")?.id)]: "ada@example.org",
        [String(byName("Pupitre")?.id)]: "a",
      },
    },
  });
  expect(ada.status(), await ada.text()).toBe(201);
  const member = (await ada.json()) as { id: string };

  // A sub-table record needs the parent RECORD's id.
  const due = await api.post(entries, {
    data: {
      typeId: dues?.id,
      parentId: member.id,
      data: {
        [String(byName("Montant")?.id)]: 42.5,
        [String(byName("Payée le")?.id)]: "2026-01-15",
      },
    },
  });
  expect(due.status(), await due.text()).toBe(201);

  // A relation value is the target record's id, in an array for multiselect.
  const concert = await api.post(entries, {
    data: {
      typeId: concerts?.id,
      data: {
        [String(byName("Lieu")?.id)]: "Salle des fêtes",
        [String(byName("Chanteurs")?.id)]: [member.id],
      },
    },
  });
  expect(concert.status(), await concert.text()).toBe(201);

  // And it reads back — including the cell envelope the reference file warns
  // about, which is what a reader will actually see.
  const read = await api.get(`${entries}?typeId=${dues?.id}&parentId=${member.id}`);
  const rows = (await read.json()) as { data: Record<string, unknown> }[];
  expect(rows).toHaveLength(1);
  const raw = rows[0]?.data[String(byName("Montant")?.id)] as { kind?: string; value?: unknown };
  expect(raw?.kind, "values arrive wrapped as {kind, value}").toBe("money");
  expect(dataOf(rows[0] ?? { data: {} })[String(byName("Montant")?.id)]).toBe(42.5);
});

test("the refusals the skill tells people to expect are the ones they get", async () => {
  const { api } = await tokenContext();
  const stamp = Date.now();
  const workspace = await api.post("/api/workspaces", {
    data: { name: `Refusals ${stamp}`, slug: `refusals-${stamp}` },
  });
  const ws = (await workspace.json()) as { id: string };
  const base = { version: 1, name: "Refused", perspectives: [], dashboards: [], workflows: [] };
  const importUrl = `/api/workspaces/${ws.id}/applications/import`;

  const unknownKind = await api.post(importUrl, {
    data: {
      ...base,
      types: [
        { id: "t1", parentId: null, kind: "object", name: "T", config: {}, sortOrder: 0 },
        { id: "f1", parentId: "t1", kind: "quantumfield", name: "F", config: {}, sortOrder: 0 },
      ],
    },
  });
  expect(unknownKind.status()).toBe(400);
  expect(((await unknownKind.json()) as { error: string }).error).toContain("unknown field kind");

  const orphan = await api.post(importUrl, {
    data: {
      ...base,
      types: [{ id: "f1", parentId: "nobody", kind: "text", name: "F", config: {}, sortOrder: 0 }],
    },
  });
  expect(orphan.status()).toBe(400);
  expect(((await orphan.json()) as { error: string }).error).toContain("missing parent");

  // 401 without the header, which is the first thing to check when a reader's
  // curl "does nothing".
  const anonymous = await pwRequest.newContext({ baseURL: API_BASE });
  const refused = await anonymous.get("/api/workspaces");
  expect(refused.status()).toBe(401);
  await anonymous.dispose();
});

/**
 * "Business logic belongs in the app" is the claim most likely to decide
 * whether somebody uses the platform or writes a codebase, so it is the one
 * that must not be taken on trust. This builds the skill's own example — a
 * rule, a formula and an automation, all inside the definition — and then
 * makes the app do it.
 */
test("logic ships inside the definition, and then actually runs", async () => {
  const { api } = await tokenContext();
  const stamp = Date.now();
  const ws = (await (
    await api.post("/api/workspaces", { data: { name: `Ops ${stamp}`, slug: `ops-${stamp}` } })
  ).json()) as { id: string };

  const imported = await api.post(`/api/workspaces/${ws.id}/applications/import`, {
    data: {
      version: 1,
      name: "Requests",
      types: [
        { id: "t1", parentId: null, kind: "object", name: "Requests", config: {}, sortOrder: 0 },
        { id: "f1", parentId: "t1", kind: "text", name: "Subject", config: {}, sortOrder: 0 },
        {
          id: "f2",
          parentId: "t1",
          kind: "dropdownselect",
          name: "Status",
          config: { options: ["New", "Approved", "Rejected"] },
          sortOrder: 1,
        },
        {
          id: "f3",
          parentId: "t1",
          kind: "number",
          name: "Days",
          config: { required: true },
          sortOrder: 2,
        },
        {
          // "A formula, when a value is derived from other values."
          id: "f4",
          parentId: "t1",
          kind: "calculation",
          name: "Hours",
          config: { formula: "{{f3}} * 7" },
          sortOrder: 3,
        },
        { id: "t2", parentId: null, kind: "object", name: "Tasks", config: {}, sortOrder: 4 },
        { id: "f5", parentId: "t2", kind: "text", name: "About", config: {}, sortOrder: 0 },
      ],
      workflows: [
        {
          id: "w1",
          name: "Approved requests become tasks",
          enabled: true,
          // Flat on the trigger, nested under `config` on the action — the
          // asymmetry the skill warns about, asserted here so the warning
          // stays true.
          trigger: { kind: "entryCreated", typeId: "t1" },
          actions: [
            { kind: "createEntry", config: { typeId: "t2", data: { f5: "About: {{f1}}" } } },
          ],
        },
      ],
    },
  });
  expect(imported.status(), await imported.text()).toBe(201);
  const app = (await imported.json()) as { id: string };

  const types = (await (
    await api.get(`/api/workspaces/${ws.id}/applications/${app.id}/types`)
  ).json()) as TypeRow[];
  const byName = (name: string) => types.find((type) => type.name === name);
  const requests = byName("Requests");
  const tasks = byName("Tasks");

  // The workflow arrived with the app, and its ids were remapped like the rest.
  const workflows = (await (
    await api.get(`/api/workspaces/${ws.id}/applications/${app.id}/workflows`)
  ).json()) as { name: string; trigger: Record<string, unknown>; actions: unknown[] }[];
  expect(workflows).toHaveLength(1);
  expect(workflows[0]?.trigger.typeId, "the trigger points at the real table").toBe(requests?.id);

  // "These run on every write, including the API" — the required rule holds
  // here, not only in the browser form.
  const entries = `/api/workspaces/${ws.id}/applications/${app.id}/entries`;
  const missing = await api.post(entries, {
    data: { typeId: requests?.id, data: { [String(byName("Subject")?.id)]: "No days given" } },
  });
  // 422, not 400: the definition was fine, the *record* was not — which is
  // the distinction the skill passes on to whoever reads a failure.
  expect(missing.status(), "a required field is refused at the API too").toBe(422);
  expect(JSON.stringify(await missing.json())).toContain("required");

  const created = await api.post(entries, {
    data: {
      typeId: requests?.id,
      data: {
        [String(byName("Subject")?.id)]: "New laptop",
        [String(byName("Status")?.id)]: "New",
        [String(byName("Days")?.id)]: 3,
      },
    },
  });
  expect(created.status(), await created.text()).toBe(201);

  // The formula computed on write.
  const row = (await created.json()) as { data: Record<string, unknown> };
  expect(dataOf(row)[String(byName("Hours")?.id)], "a calculation runs on the way in").toBe(21);

  // And the automation fired: a task exists that nobody created by hand.
  await expect
    .poll(
      async () => {
        const list = await api.get(`${entries}?typeId=${tasks?.id}`);
        return ((await list.json()) as { data: Record<string, unknown> }[]).map(
          (task) => dataOf(task)[String(byName("About")?.id)],
        );
      },
      { message: "the entryCreated workflow should have created a task" },
    )
    .toEqual(["About: New laptop"]);
});

/**
 * "Somebody with no account can still start."
 *
 * The legacy platform let a visitor work immediately and sign up afterwards,
 * and this one keeps that: a guest account can hold workspaces, mint a token,
 * and build. The skill tells the *user* to make that account rather than making
 * one itself, and the reason is the second assertion here — the guest session
 * belongs to whoever holds the cookie, so an agent that signs itself in owns an
 * app the person cannot open.
 */
test("a guest account can hold a token, a workspace and an app", async () => {
  const guest = await pwRequest.newContext({ baseURL: API_BASE });
  const signedIn = await guest.post("/api/auth/sign-in/anonymous");
  expect(signedIn.status(), "no email, no password").toBe(200);
  const session = (await signedIn.json()) as { user: { emailVerified: boolean } };
  expect(session.user.emailVerified, "nothing was validated").toBe(false);

  // The same token flow the skill walks a person through, from a guest session.
  const minted = await guest.post("/api/me/tokens", { data: { name: "agent" } });
  expect(minted.status(), await minted.text()).toBe(201);
  const { token } = (await minted.json()) as { token: string };

  const api = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  const stamp = Date.now();
  const ws = await api.post("/api/workspaces", {
    data: { name: `Guest ${stamp}`, slug: `guest-${stamp}` },
  });
  expect(ws.status(), "a guest may own a workspace").toBe(201);
  const workspace = (await ws.json()) as { id: string };
  const app = await api.post(`/api/workspaces/${workspace.id}/applications/import`, {
    data: DEFINITION,
  });
  expect(app.status(), await app.text()).toBe(201);

  // And the reason the *user* must be the one to click "just try it": a
  // stranger — which is what their browser is, holding no cookie of this
  // session — cannot reach any of it.
  const stranger = await pwRequest.newContext({ baseURL: API_BASE });
  expect((await stranger.get("/api/workspaces")).status()).toBe(401);
  await stranger.dispose();
  await guest.dispose();
  await api.dispose();
});

/**
 * "Look before creating." A workspace is what this platform bills and
 * organises by, so an agent that mints one per app is a bill and a mess. The
 * list call the skill opens with is what makes reuse possible, so it has to
 * carry enough to choose on.
 */
test("the workspace list says enough to reuse one", async () => {
  const { api } = await tokenContext();
  const stamp = Date.now();
  const created = await api.post("/api/workspaces", {
    data: { name: `Acme ${stamp}`, slug: `acme-${stamp}` },
  });
  expect(created.status()).toBe(201);

  const listed = await api.get("/api/workspaces");
  expect(listed.ok()).toBeTruthy();
  const rows = (await listed.json()) as { id: string; name: string; role: string }[];
  const mine = rows.find((row) => row.name === `Acme ${stamp}`);
  expect(mine, "the workspace the caller just made is in their list").toBeTruthy();
  // The role decides whether an app can go in it at all, so a chooser that
  // could not see it would have to try and fail to find out.
  expect(mine?.role, "creating one makes you its owner").toBe("owner");
});

/**
 * The frontmatter is the skill's whole trigger, and it is machine-read.
 *
 * It was broken from the day it was written: the description is one long
 * sentence containing `code: a Simitless app…`, and a plain YAML scalar
 * cannot hold `": "` — the parser gives up and the skill loads with **empty
 * metadata**, every field silently dropped. A skill with no description is a
 * skill no model ever reaches for, which is the one thing it exists to do,
 * and nothing said so: the file reads perfectly to a human.
 *
 * So the frontmatter is parsed by a real YAML parser here rather than eyeballed.
 * `claude plugin validate --strict marketplace/plugins/simitless` is the
 * authoritative version of this check; this is the one that runs in the gate.
 */
test("the skill's frontmatter parses, so a model can read its description", () => {
  const skill = readFileSync(
    new URL(
      "../../../marketplace/plugins/simitless/skills/build-with-simitless/SKILL.md",
      import.meta.url,
    ),
    "utf8",
  );
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(skill)?.[1];
  expect(frontmatter, "SKILL.md opens with a --- frontmatter block").toBeTruthy();

  const meta = parseYaml(String(frontmatter)) as { name?: string; description?: string };
  expect(meta.name, "the skill's invocation name").toBe("build-with-simitless");
  // The description is the only part a model reads before deciding whether to
  // open the rest, so an empty one is the failure, not a cosmetic issue.
  expect(meta.description?.length ?? 0).toBeGreaterThan(200);
  expect(meta.description).toContain("instead of writing and hosting a CRUD codebase");
});

/**
 * The catalogue exists twice, and the second copy is the one people paste.
 *
 * A marketplace added by URL downloads only the JSON, so the mirror served
 * from the site cannot use the relative plugin path the repository copy uses —
 * it names the public repository instead. Two files by necessity, which means
 * they can disagree, and a mirror that advertises a version nobody can install
 * fails at somebody else's keyboard.
 */
test("the marketplace mirror the site serves agrees with the catalogue in the repo", async ({
  baseURL,
}) => {
  const canonical = JSON.parse(
    readFileSync(
      new URL("../../../marketplace/.claude-plugin/marketplace.json", import.meta.url),
      "utf8",
    ),
  );

  const api = await pwRequest.newContext({ baseURL });
  const served = await api.get("/claude-plugin.json");
  expect(served.ok(), "the web app serves the mirror at /claude-plugin.json").toBeTruthy();
  const mirror = (await served.json()) as typeof canonical;
  await api.dispose();

  // Same marketplace name, or a reader who adds both ends up with two entries
  // rather than one replacing the other.
  expect(mirror.name).toBe(canonical.name);
  expect(mirror.plugins.map((p: { name: string }) => p.name)).toEqual(
    canonical.plugins.map((p: { name: string }) => p.name),
  );
  expect(mirror.plugins[0].version).toBe(canonical.plugins[0].version);
  // The mirror must not carry the repo copy's relative source: it would resolve
  // against a local copy the URL route never downloads.
  expect(typeof mirror.plugins[0].source, "the mirror names a fetchable source").toBe("object");
});
