# Publishing and deploying

What leaves this repository, where it goes, and what has to be true first.

Three kinds of artefact, and they are independent — publishing a package does
not deploy anything, and deploying does not publish anything:

| Artefact | Where | Who consumes it |
| --- | --- | --- |
| **npm packages** (`@simitless/mcp-server`, `@simitless/plugin-sdk`, …) | npm registry | somebody wiring an agent to an instance, or writing a plugin |
| **Agent skills** (`skills/build-with-simitless/`) | copied from the repo, later a marketplace | somebody's LLM |
| **The application** (server + web + Postgres + Caddy) | your own hosts, via `docker-compose.prod.yml` | end users |

## Before any of it: the gate

There is no CI to lean on — the org's Actions minutes are exhausted, so every
run fails in seconds with no logs (README §Tests). A local full run **is** the
release gate, and it is the only evidence anything works:

```sh
# Reset the database first. Every time, including a re-run.
su postgres -c "psql -p 5433 -c 'DROP DATABASE simitless_data' -c 'DROP DATABASE simitless_control' \
  -c 'CREATE DATABASE simitless_control OWNER simitless' -c 'CREATE DATABASE simitless_data OWNER simitless'"
pnpm db:migrate
pnpm format && pnpm typecheck && pnpm lint && pnpm test
cd tests/e2e && pnpm exec playwright test
```

The `/ship` skill runs that sequence in order and explains each step's failure
modes. Record the numbers wherever the release is described; "it passed" without
a count is not a claim anybody can check.

---

## npm packages

**Nothing is published yet.** Every package still sits at `0.1.0` and none has
been pushed to the registry. Publishing is deliberate, not automatic: there is
no release workflow, and adding one before the first manual publish would
automate a process nobody has performed.

### What is ready

`@simitless/mcp-server` is packaged and smoke-tested: it builds to `dist/`,
carries a shebang, ships seven files (5.9 kB), and its binary answers
`tools/list` over stdio. It is the one worth publishing first, because it is
what makes the `npx -y @simitless/mcp-server` line in every configuration
example true.

`@simitless/plugin-sdk` is packaged too: it builds to `dist/` (28 emitted files
plus `LICENSE`, `package.json` and `README.md` — 54 kB), both entry points load
under plain Node with no bundler, and React stays an optional peer so a
server-only plugin never pulls it in. It is what somebody writing a field kind
against a hosted instance installs.

### Publishing either of them

```sh
cd packages/mcp-server          # or packages/plugin-sdk
pnpm build                      # prepublishOnly runs this too; run it yourself to see it
pnpm pack --dry-run             # read the file list before it is public
pnpm publish --access public    # scoped packages default to private
```

**`pnpm publish`, not `npm publish` — this is not a preference.** `plugin-sdk`
ships two module graphs: the repo resolves `@simitless/plugin-sdk` straight to
`src/*.ts` so an edit is visible to all 53 plugins with no build step, and the
tarball has to point at `dist/*.js` instead. A `publishConfig.exports` block
performs that swap at pack time — and `publishConfig` field overrides are a
**pnpm** feature. `npm publish` ignores them and would upload a package whose
`exports` point at `./src/index.ts`, which is not in `files` and is TypeScript
besides. Every consumer would fail to resolve it, and the version would be
burnt. `pnpm pack --dry-run` shows the swapped `package.json`, so check it
rather than trusting the source file.

Check before pressing it:

- **The `@simitless` scope exists on npm and you can publish to it.**
  `npm org ls simitless` or `npm access list packages @simitless`. A first
  publish into a scope nobody owns fails; a first publish into a scope somebody
  *else* owns is worse.
- **`npm whoami`** is the account you meant, with 2FA where the registry asks.
- **The version is not already taken.** npm refuses a re-publish of the same
  version, and unpublishing is limited to 72 hours and leaves the version burnt
  either way. Bump rather than force.
- **`pnpm pack --dry-run` lists only `dist/`, `LICENSE`, `package.json` and
  `README.md`.** No `.env`, no source, no tests. `files` in `package.json` is
  what controls this; changing it changes what the world sees.
- **The tarball's `exports` point at `dist/`** (plugin-sdk — see above).
- **The built entry points load under Node**, which is the one thing a
  typecheck cannot tell you:
  ```sh
  node -e 'import("./dist/index.js").then(m => console.log(Object.keys(m).length))'
  node -e 'import("./dist/client.js").then(m => console.log(Object.keys(m).length))'
  ```
  A missing `.js` on a relative import compiles clean and throws here. That is
  why the SDK sources spell their own imports `./cell.js` — TypeScript resolves
  that back to `cell.ts`, so one spelling serves the repo and Node both.
- **The README renders, and every link in it resolves for a logged-out
  reader.** It is the package's whole landing page, and **this repository is
  private** — a `github.com/Simitless/Platform/...` link shows a 404 to
  everybody who is not a member, which reads as an abandoned project rather
  than a closed one. Both package READMEs say where the source is in prose
  instead. Revisit them the day the repository opens.

### The other packages

`@simitless/core` is AGPL-3.0 and carries the database schema; publishing it
would be a decision about what the open platform *offers as a library* rather
than a packaging step. Not urgent, and not accidental.

Field/view plugins are MIT and could publish, but they are only useful inside a
deployment that loads them, so there is no audience yet.

### Versioning

Everything moves together at one version today, which is honest for a
pre-launch repo where nothing is published. The moment two packages are on the
registry at different versions, that stops being true and something has to
decide: either a single version for all (simple, noisy — every package bumps
when any does) or independent versions (accurate, needs tooling). Decide it
before the second publish, not after.

---

## Agent skills

`skills/build-with-simitless/` is installed by copying, so "publishing" it means
committing it — done. What is *not* done is distribution: a marketplace listing
is how somebody who has never seen this repo ends up with the skill, and no
amount of writing inside the repo substitutes for that.

Whatever the destination, the same rule applies as for npm: the skill's promises
about the API are asserted by `tests/e2e/specs/skill-build-with-simitless.spec.ts`,
so run it before shipping a change to the skill. A skill that documents an
endpoint the deployment no longer has is worse than no skill.

---

## Deploying the application

```sh
cp .env.example .env    # POSTGRES_PASSWORD, DOMAIN, BETTER_AUTH_SECRET at minimum
docker compose -f docker-compose.prod.yml up -d --build
```

Caddy terminates TLS for `DOMAIN` (automatic certificates for public names),
serves the built web app, and proxies `/api`, `/ws` and `/files` to the server.
The server applies pending migrations on boot — to the control database, the
shared data database, and every dedicated workspace database.

### What to check before the first deploy

- **`BETTER_AUTH_SECRET` and `CREDENTIALS_SECRET` are real random values.**
  The second one keys the workspace credential store *and* the M37 corpus
  HMAC; rotating it later unlinks that history rather than corrupting it, but
  you cannot un-leak it.
- **`.env` is complete.** `config.test.ts` fails the build for any key missing
  from `.env.example`, which keeps the documentation honest, but nothing checks
  that a *deployment* set the optional ones it actually needs — SMTP, S3,
  quotas. `docs/OPERATIONS.md` is the list.
- **Backups have somewhere to go** before there is anything to lose
  (OPERATIONS.md §Backups).
- **`TRUST_PROXY` matches the topology.** Every per-IP rate limit reads the
  client address through it; wrong here means either one visitor is limited for
  everybody or nobody is limited at all.

### Migrations

Applied on boot, forward-only, one file per change under
`apps/server/src/db/migrations/`. There is no down-migration machinery and
that is deliberate: a rollback of a schema change is a new migration that
undoes it, written knowingly, rather than a script nobody has run against real
data.

A deploy that adds a migration therefore cannot be rolled back by redeploying
the previous image alone — the schema stays ahead. Take a backup first; that is
the actual rollback plan.

### Afterwards

- `GET /api/health` reports the version and git SHA the container is running.
- `/api/docs` renders the OpenAPI reference the deployment actually serves,
  which is the fastest check that plugins loaded as expected.
- `/admin` (for `ADMIN_EMAILS`) shows live-ops: sessions, AI spend, storage,
  the M37 corpus counters.
