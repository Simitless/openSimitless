# Simitless Platform

Open, extensible no-code data platform — the reboot of simitless-pro on a
modern stack: TypeScript, Fastify, Postgres, React 19, and a plugin SDK.

## Architecture

```
apps/
  server/          Fastify API + WebSocket realtime (AGPL)
  web/             React 19 + Vite + Tailwind client (AGPL)
packages/
  core/            Domain schemas (Drizzle) + shared validation (AGPL)
  plugin-sdk/      Typed addon contracts — MIT, so third-party addons
                   can use any license
plugins/
  field-text/      Built-in field types, implemented through the same
  field-number/    plugin API that third-party addons use
```

**Two database planes.** The *control plane* (one shared Postgres database)
holds users, the workspace registry, memberships, and a routing table. The
*data plane* holds workspace app data — applications, user-defined schemas
("types"), and entries. By default every workspace lives in the shared data
database; a row in `workspace_databases` can point any workspace at a
dedicated Postgres instead (including one the customer hosts). All data
access resolves through that routing table (`apps/server/src/db/routing.ts`).

**Entries storage.** A schema per workspace, and inside it **one table per
object type** (`ent_<typeId>`), with user field values in a JSONB `data`
column keyed by each field's short **storage key** rather than its 28-character
id. A generated tsvector column provides uniform full-text search across all
user schemas, and per-field expression indexes are created on demand the first
time a field is filtered or sorted on. Field validation is delegated to
field-type plugins via the registry. The reasoning, the alternatives and the
measurements are in [docs/DESIGN-STORAGE.md](docs/DESIGN-STORAGE.md).

**Realtime.** All writes flow through the API, which publishes invalidation
events on `/ws`; clients invalidate their queries on receipt.

## Development

Requirements: Node >= 22, pnpm 10, and Postgres — via Docker, or installed
natively.

```sh
pnpm install
pnpm db:up        # start Postgres (docker-compose.dev.yml)
pnpm dev          # server on :3001 (control plane migrates on boot), web on :5173
```

The build tool phones home, and you may not want it to. Turborepo reports
anonymous usage to Vercel by default; it has nothing to do with the platform
itself — a *deployment* sends no telemetry anywhere, which `scripts/self-host.sh`
says out loud — but it is your machine, so:

```sh
pnpm turbo telemetry disable   # once, per machine
# or, per command: TURBO_TELEMETRY_DISABLED=1 pnpm test
```

It is not disabled in `turbo.json` because Turborepo has no setting there for
it, and forcing it through every script in `package.json` would put a decision
about a contributor's machine into a file they did not choose to run.

Everything in the repo expects Postgres on **:5433** (`.env`), including the
default connection string each DB-backed test falls back to. With a native
install rather than Docker, move the cluster's port there rather than
overriding the variable in each place that reads it:

```sh
sed -i 's/^port = .*/port = 5433/' /etc/postgresql/<ver>/main/postgresql.conf
pg_ctlcluster <ver> main restart
pnpm db:migrate
```

`.claude/hooks/session-start.sh` does all of that automatically, so a sandbox
with no Docker still gets a working database.

Auth is Better Auth (email/password + cookie sessions) mounted at
`/api/auth/*`; create an account from the web app's sign-up form. All
workspace routes require a session and workspace membership.

### The API

The whole platform is reachable over HTTP — the web app uses nothing else.
`GET /api/openapi.json` serves an OpenAPI 3.1 description of this
deployment, generated from the routes the server actually serves, so it is
never out of date. Feed it to a client generator, an HTTP client, or an
agent toolchain:

```sh
curl -s localhost:3001/api/openapi.json | jq '.paths | keys'
```

Authenticate with a session cookie or a personal `sim_…` token
(`Authorization: Bearer sim_…`, mintable from the account page and scopable
to one workspace and/or read-only).

### Formatting

[Biome](https://biomejs.dev) formats the TypeScript and JavaScript sources —
one Rust binary, no plugin chain, and it checks the whole repo in well under
a second. CI runs `format:check` first, so a formatting failure is reported
in seconds rather than after the typecheck.

```sh
pnpm format         # rewrite anything that isn't formatted
pnpm format:check   # what CI runs — passes only when nothing would change
```

`biome.json` sets the house style (100 columns, two-space indent, double
quotes, trailing commas). The template catalogue under
`packages/templates/catalog/` is shipped data rather than source and is left
alone, as is `legacy/`.

### Linting

```sh
pnpm lint           # also what CI runs, right after format:check
```

The linter runs an explicit allow-list of rules rather than Biome's
recommended preset, and every enabled rule is at **zero findings** — so CI can
fail on a new one. Enabling a rule is a deliberate act: bring it to zero
first, then add it to `biome.json`.

Currently enforced: unused imports / variables / parameters, `noVoidTypeReturn`,
`useExhaustiveDependencies`, `useJsxKeyInIterable`, `noImplicitAnyLet`,
`noAssignInExpressions`, `noShadowRestrictedNames`, `useIterableCallbackReturn`.

Where a hook's dependencies are deliberately partial — a run-once effect, or
deps compared by serialised value because the identities change every render —
there is a `biome-ignore` comment giving the reason. Note that the directive
must sit on the line *immediately* above the code; put prose on the lines
above that, or the suppression silently does nothing (Biome reports it as
`suppressions/unused`).

Not yet enabled, with counts, rationale and a suggested order:
DECISIONS.md's Component-audit backlog, item 13. The short version is that the accessibility rules (76 findings) are
real product work deserving their own milestone, and `noNonNullAssertion`
(195, mostly `!` in tests) should stay off.

### Tests

```sh
pnpm turbo typecheck test          # types + unit suites, every package
pnpm --filter @simitless/e2e e2e   # Playwright end-to-end (starts server + web)
```

#### Running the whole suite on your own machine

Everything below works on Linux, macOS, and Windows **inside WSL2** — run it
from the WSL filesystem (`~/…`), not from `/mnt/c/…`, where filesystem watching
and Playwright are both far slower.

```sh
git clone … && cd Platform
cp .env.example .env               # the defaults are the dev values
pnpm install
docker compose -f docker-compose.dev.yml up -d    # Postgres on :5433
pnpm db:migrate                                   # both planes
pnpm exec playwright install --with-deps chromium # once
pnpm turbo typecheck test          # ~1 min, no database needed
pnpm --filter @simitless/e2e e2e   # ~6-9 min from a fresh database
```

`pnpm dev` runs the stack itself (server :3001, web :5173) if you want to click
around; **stop it before running e2e** — see the first warning below.

To re-run from clean, which you should before any full run:

```sh
docker compose -f docker-compose.dev.yml down -v  # drops the volume
docker compose -f docker-compose.dev.yml up -d
pnpm db:migrate
```

The end-to-end suite drives a browser for the UI journeys. If the sandbox or
CI image already ships a Chromium that doesn't match the build Playwright
expects (`Executable doesn't exist at …`), point it at the installed one
instead of downloading another: `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome
pnpm --filter @simitless/e2e e2e`.

**CI is not running as of 2026-11-19**: the org is out of Actions credit for
the month, and every job dies in a second or two with no runner and no log.
Until it is back the local gate below is the gate, with the production build
(`pnpm build`) and the four pull-request checks
(`scripts/process-checks.sh "<title>"`) added to it; `CLAUDE.md` has the
table. What follows describes CI as it is when it runs.

**CI runs on every pull request and every push to `main`** (2026-11-13 to
2026-11-19, and again when the credit is back): a `checks` job — format, lint, typecheck, unit tests, build — in
about seven minutes, and an `e2e` job running this whole suite on one worker in
about fifty-five; a `test` job is green when both are, and is the name the
branch ruleset requires. Four more checks look at the pull request itself —
title, commits, secrets, size (`.github/workflows/process.yml`; `CLAUDE.md`
has the process they belong to). A red ❌ means something; read the job. The `e2e` log ends
with the database container's own output, so the suite's result is above the
bottom: search for `passed (`.

Between 2026-08-07 and 2026-11-13 the org's Actions minutes were exhausted and
**every** run failed after two or three seconds, on branches and on `main`
alike, with no runner assigned and no logs. Older commits and comments were
written in that period and say so. If a run ever dies in seconds again, with
`main` failing the same way, check
[the run list](https://github.com/Simitless/Platform/actions) before looking
for a code cause.

The **local full run is still the gate you can act on**: twelve minutes
instead of fifty-five, before anybody is waiting: reset the database, run the
whole suite, and record the numbers in the PR. CI is the second opinion, and
not a redundant one — it is slower and by its last specs holds some seven
hundred workspaces, so it catches what is merely slow per workspace.

Two things that waste an afternoon if you meet them without warning:

**Stop your own dev servers first.** `reuseExistingServer` is on outside CI, so
if `pnpm dev` is already running, Playwright uses *that* rather than starting
its own — and yours does not carry the environment `playwright.config.ts`
injects. The suite then runs under production abuse limits with no platform
admin, and every spec that signs up an account fails at the door
(`429 too many accounts created from this address`, `platform admin only`).
274 failures, none of them real. Nothing in the output points at the cause.

**Reset the database before a full run, not when it starts crawling.** Each
test leaves its workspace behind, one schema apiece with a table per type, and
nothing collects them. This was first written as "when it starts crawling";
2026-08-08 showed that is too late, because the suite bloats *within a single
run*:

| starting state | wall clock | outcome |
|---|---|---|
| fresh database (413 relations) | **8.6 min** | 331 passed, 0 failed |
| after a day of runs (101k relations) | — | mass 60 s timeouts from ~test 60 |
| partly bloated, ending at 64k relations | **29.6 min** | 6 failed, all timeouts |
| ~349 schemas carried over | **14.8 min** | 5 failed — **the API server died mid-run** |

Those six re-ran green in **43 seconds** on a fresh database. Nothing in the
output says "the database is slow": they present as ordinary timeouts, an empty
dropdown, a locator that never appears — indistinguishable from a real
regression, and they will send you looking for one.

**And it does not always present as a timeout.** On 2026-08-09 the fourth row
above killed the `:3001` process outright around test 297: four specs failed
with `socket hang up` and `connect ECONNREFUSED 127.0.0.1:3001`, the server
came back, and the run finished. A dead server reads as a far more serious
regression than a slow one, and it is the same cause — the identical commit
passed **374/374 in 7.2 min** from a fresh database minutes later. Before
debugging a mid-run connection failure, check how long the run took: roughly
double the usual wall clock is the tell.

**Reset before *every* full run, including a re-run of one you just did.** A
single pass leaves ~380 workspace schemas behind, which is already enough to
put the next pass into the timeout band — so "reset, run, see one flake, run
again" is a trap: the second run starts bloated and fails far worse than the
first. That is not a re-run confirming a problem, it is a different problem.

Recreating the databases takes seconds:

```sh
su postgres -c "psql -p 5433 -c 'DROP DATABASE simitless_data' -c 'DROP DATABASE simitless_control' \
  -c 'CREATE DATABASE simitless_control OWNER simitless' -c 'CREATE DATABASE simitless_data OWNER simitless'"
pnpm db:migrate
```

## Publishing

npm packages, agent skills and deploys each have their own pre-flight — see
[docs/PUBLISHING.md](docs/PUBLISHING.md). Nothing is on npm yet, deliberately.

## Production

```sh
./scripts/self-host.sh --domain apps.example.com --admin you@example.com
```

That is the whole first run: it generates `POSTGRES_PASSWORD` and
`BETTER_AUTH_SECRET`, writes `.env`, brings the stack up and waits until
`/api/ready` answers. Docker is the only prerequisite — no Node, no pnpm — and
re-running never overwrites a value it already wrote.
[docs/SELF-HOSTING.md](docs/SELF-HOSTING.md) covers upgrading, the backup
drill, and what to do when it does not come up. The long way round is still
there:

```sh
cp .env.example .env    # set POSTGRES_PASSWORD, DOMAIN and BETTER_AUTH_SECRET
docker compose -f docker-compose.prod.yml up -d --build
```

Caddy terminates TLS for `DOMAIN` (automatic certificates for public
domains), serves the static web build, and proxies `/api`, `/ws` and
`/files` to the server. Before the server starts, a one-shot `migrate`
service brings every workspace schema up to date — in the shared data
database and every dedicated one — and the server itself applies the
control-plane migrations on boot. Every `up` runs that step again, so an
upgrade is still pull-and-`up`; see [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md) §2.

To try the prod stack on your own machine, set `DOMAIN=localhost` and open
https://localhost (accept the self-signed certificate). Optional features —
SMTP, S3 storage, Redis, Sentry/OTel, quotas, `/admin` access — are all
plain environment variables; see `.env.example` and
[docs/OPERATIONS.md](docs/OPERATIONS.md).

## Building apps from an LLM

`marketplace/plugins/simitless/skills/build-with-simitless/` is an agent skill —
prose for Claude, Cursor or anything else that reads skills. The model gains two
things: the judgement to suggest a Simitless app *before* it scaffolds a CRUD
codebase, and the format to build one in a single API call. It needs an instance
URL and a personal API token (**Account → API tokens**) and nothing else.

For Claude Code it ships as a plugin, with `packages/mcp-server` wired up beside
it so the tools arrive with the judgement:

```sh
/plugin marketplace add Simitless/Platform
/plugin install simitless@simitless
```

For anything else, copy the skill folder into `~/.claude/skills/` or your tool's
equivalent. [marketplace/README.md](marketplace/README.md) has both, and how the
catalogue is published.

Somebody with no account needs nothing up front: the assistant builds in a guest
account and hands over a claim link, which shows what was built and moves it onto
a real account at sign-up. Its claims are executed rather than trusted —
`tests/e2e/specs/skill-build-with-simitless.spec.ts` walks the skill end to end
over a bearer token. See [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).

## Writing an addon

```ts
import { defineFieldType, definePlugin, valid, invalid } from "@simitless/plugin-sdk";
import { z } from "zod";

export default definePlugin({
  name: "my-org/field-rating",
  version: "0.1.0",
  fieldTypes: [defineFieldType({
    kind: "rating",
    name: "Rating",
    operators: ["eq", "gt", "lt"],
    config: z.object({ max: z.number().optional() }),
    value: z.number({ error: "expected an integer rating" }).int(),
    // `value` is a number and `config.max` is `number | undefined` — both
    // inferred from the schemas above, so there is nothing to narrow by hand
    // and a mistyped config key is a compile error rather than `undefined`.
    validate(value, config) {
      const max = config.max ?? 5;
      return value < 0 || value > max ? invalid(`must be between 0 and ${max}`) : valid;
    },
  })],
});
```

The schemas are runtime objects, not just types: the platform parses the value
and the config against them before each hook, so the type is earned at the
boundary — a CSV import, a webhook payload, a row written before a field was
converted. They also become named components in `GET /api/openapi.json`, so a
kind that declares its shape is a kind API consumers can see the shape of.

One rule is worth knowing before you write the schema: a constraint belongs in
`value` when a value violating it should read as **absent everywhere**, and
stays a rule in `validate` when the value still means something to a reader.
`max` above is a rule because lowering it must not blank the ratings already
stored. [docs/DESIGN-FIELD-TYPES.md](docs/DESIGN-FIELD-TYPES.md) has the
reasoning and two more rules like it.

The client half (`./client` export) contributes the React components:

```tsx
import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "my-org/field-rating",
  fieldTypes: [{
    kind: "rating",
    Input: ({ value, onChange }) => (/* editing widget */),
    Cell: ({ value }) => (/* table cell renderer */),
  }],
});
```

Register the server half in `apps/server/src/plugins.ts` and the client half
in `apps/web/src/plugins.ts` (build-time loading; runtime marketplace loading
is a later phase). Built-in field types use exactly the same API.

Inside this repo `@simitless/plugin-sdk` resolves to its TypeScript sources, so
a change to a contract reaches all 56 plugins with no build step. It also
builds to `dist/` for npm, which is how somebody outside the repo writes an
addon — [docs/PUBLISHING.md](docs/PUBLISHING.md) covers that, including why it
must be published with `pnpm` rather than `npm`.

## Licensing

- Platform (apps, core, built-in plugins): **AGPL-3.0-only** — [LICENSE](LICENSE)
- `@simitless/plugin-sdk`: **MIT** — addons may use any license
  ([packages/plugin-sdk/LICENSE](packages/plugin-sdk/LICENSE))
- `@simitless/mcp-server` and the Claude Code plugin: **MIT**

Each `package.json` declares its own `license`, and the two MIT packages carry
their text so it travels with the npm tarball. The root `LICENSE` is the AGPL
that covers everything else.

Where the line between the open build and a commercial one sits, and what a
hosted offering would meter, is in [docs/COMMERCIAL.md](docs/COMMERCIAL.md) —
a decision document rather than a decided one.
