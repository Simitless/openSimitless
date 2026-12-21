# Publishing and deploying

What leaves this repository, where it goes, and what has to be true first.

Three kinds of artefact, and they are independent — publishing a package does
not deploy anything, and deploying does not publish anything:

| Artefact | Where | Who consumes it |
| --- | --- | --- |
| **npm packages** (`@simitless/mcp-server`, `@simitless/plugin-sdk`, …) | npm registry | somebody wiring an agent to an instance, or writing a plugin |
| **The Claude Code plugin** (`marketplace/`) | a public git repository, mirrored at `simitless.com/claude-plugin.json` | somebody's LLM |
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

### The dress rehearsal (2026-08-10): both consumed for real, from a registry

"Packaged" is a claim about our side; a rehearsal tested the consumer's. Both
packages were published to a **local Verdaccio registry** configured to serve
`@simitless/*` from local publishes only — no npmjs uplink for the scope, so a
"pass" could not be quietly served by the public registry — and then consumed
exactly as a stranger would:

- **`pnpm publish` applied the `publishConfig.exports` swap on a real publish**,
  not just on `pack`: the registry's copy of `plugin-sdk` serves `exports`
  pointing at `dist/*.js`.
- **`plugin-sdk`, server half:** a fresh out-of-repo project ran `npm install
  @simitless/plugin-sdk zod typescript`; the SDK's README example — extracted
  from the *installed* README, verbatim — compiled under `--strict` NodeNext
  with `skipLibCheck: false`, and the compiled addon ran under plain Node:
  schema-refused a malformed value, rule-refused a branch SIRET, formatted via
  `toText`. React was absent from `node_modules` throughout — the optional peer
  stays optional.
- **`plugin-sdk`, client half:** after adding `react` + `@types/react`, a
  `.tsx` component importing `HelpTip`, `useAutofocusRef` and `FieldInputProps`
  from `@simitless/plugin-sdk/client` compiled and both entries loaded under
  Node (38 and 41 exports). The published types caught a deliberate misuse
  (`HelpTip` takes children, not a `text` prop) at compile time.
- **`mcp-server` via real `npx`:** with the npx cache cleared first, `npx -y
  @simitless/mcp-server` resolved cold from the registry and, against a live
  local instance with a fresh account's `sim_…` token, ran the whole journey
  the skill describes: `initialize` → `tools/list` (13 tools) →
  `create_workspace` → `list_field_kinds` (56) → `import_app_definition`
  (namedselect in pipe form) → `get_app_schema` for the real ids →
  `create_entry` → `list_entries` (the cell envelope came back) → and a 422
  refusal, not a crash, for a value outside the select's options.

**No product bugs.** The one failure the rehearsal produced was in the test
driver itself (`listed.entries ?? listed` — on a bare-array response,
`.entries` is `Array.prototype.entries`, a truthy *method*), which is worth a
line here because an agent consuming `list_entries` could write the same guard:
the response is a JSON **array**, so test `Array.isArray` first. Diagnosed by
putting a logging proxy between the MCP server and the API and reading what
actually crossed the wire.

One journey fact worth knowing before writing a client: `import_app_definition`
returns the created application row, **not** an id map — the real type and
field ids are read from `get_app_schema` afterwards, which is the documented
flow and what the skill teaches.

### Publishing either of them

```sh
cd packages/mcp-server          # or packages/plugin-sdk
pnpm build                      # prepublishOnly runs this too; run it yourself to see it
pnpm pack --dry-run             # read the file list before it is public
pnpm publish --access public    # scoped packages default to private
```

Since B42 the package carries a third entry, `./external` — the author-side
connector for runtime-installed views (`connectSimitlessView`). It is
React-free on purpose, and both `exports` maps (dev and `publishConfig`)
name it; a publish that drops it breaks every externally-hosted plugin page
importing from `@simitless/plugin-sdk/external`.

**`pnpm publish`, not `npm publish` — this is not a preference.** `plugin-sdk`
ships two module graphs: the repo resolves `@simitless/plugin-sdk` straight to
`src/*.ts` so an edit is visible to all 56 plugins with no build step, and the
tarball has to point at `dist/*.js` instead. A `publishConfig.exports` block
performs that swap at pack time — and `publishConfig` field overrides are a
**pnpm** feature. `npm publish` ignores them and would upload a package whose
`exports` point at `./src/index.ts`, which is not in `files` and is TypeScript
besides. Every consumer would fail to resolve it, and the version would be
burnt. `pnpm pack --dry-run` shows the swapped `package.json`, so check it
rather than trusting the source file.

To re-run the rehearsal before the real publish (worth it if anything in
either package changed since 2026-08-10): `npx verdaccio` with `@simitless/*`
scoped to local-only, publish both packages at it with
`NPM_CONFIG_USERCONFIG=<authfile> pnpm publish --registry http://localhost:4873
--no-git-checks`, then consume — `npm install` in a fresh directory for the
SDK, `npm_config_registry=… npx -y @simitless/mcp-server` against a running
instance for the server. The consumer is the test; reading the tarball again
is not.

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
  private** — a `github.com/Simitless/openSimitless/...` link shows a 404 to
  everybody who is not a member, which reads as an abandoned project rather
  than a closed one. Both package READMEs say where the source is in prose
  instead. Revisit them the day the repository opens.

### The other packages

`@simitless/core` is AGPL-3.0 and carries the database schema; publishing it
would be a decision about what the open platform *offers as a library* rather
than a packaging step. Not urgent, and not accidental.

Field/view plugins are MIT and could publish, but they are only useful inside a
deployment that loads them, so there is no audience yet.

### Releases of the platform (B151)

A release is a version in every `package.json`, a `vX.Y.Z` tag on `main`, and
a GitHub release with its notes. `scripts/release.sh` does the first two in
two steps, because `main` takes changes only through pull requests:

```sh
scripts/release.sh prepare 0.2.0     # a chore/release-0.2.0 branch with every package bumped
# push it, open the pull request, let it merge
scripts/release.sh tag 0.2.0         # tag main and push the tag
scripts/release.sh tag 0.2.0 --security   # the same, marked as fixing a security issue
```

The tag starts `.github/workflows/release.yml`, which refuses a tag that
disagrees with `apps/server/package.json` and publishes the GitHub release.
A `--security` tag puts `[security]` in its title, which is what
`simitless.org/latest.json` reads, so the update check of every instance
behind it marks the upgrade. Nothing else is published by hand. The first
release is `v0.1.0`: the version every instance already reports, so it needs
only `tag`.

Run the gate on the commit you tag; the release's notes are generated from
the pull requests merged since the previous tag.

### Versioning

Everything moves together at one version today, which is honest for a
pre-launch repo where nothing is published. The moment two packages are on the
registry at different versions, that stops being true and something has to
decide: either a single version for all (simple, noisy — every package bumps
when any does) or independent versions (accurate, needs tooling). Decide it
before the second publish, not after.

---

## The Claude Code plugin

**This repository is the marketplace.** `.claude-plugin/marketplace.json` at
the root is the catalogue Claude Code fetches when somebody runs `/plugin
marketplace add Simitless/openSimitless`, and it points at
`marketplace/plugins/simitless`. There is nothing to build and nothing to copy;
publishing is this repository becoming public.

**A separate public repository was the obvious alternative, and it is not
needed.** This one goes public at release; a marketplace clone of it costs
about 5 MB packed and 19 MB checked out, which is nothing against the "large
repositories can time out" case the plugin documentation warns about. What one
repository buys is that the plugin cannot drift from the API it documents: the
commit that changes an endpoint changes the skill that promises it, and one
gate runs over both. Two repositories would have made that a synchronisation
problem nobody would remember to do.

The cost is that **nothing installs from GitHub until this repository is
public**, and there are two ways round that if the skill has to travel first:

- **`simitless.com/claude-plugin.json`** — a second catalogue, served straight
  out of `apps/web/public/`, that anybody can add by URL. A URL-added
  marketplace downloads *only* that file, so it cannot use the relative plugin
  path the root catalogue uses; it names this repository as a `git-subdir`
  source, which means it too starts working the day the repository opens. It is
  live now and it is the right thing to hand somebody in a chat. Two files that
  can disagree, so an e2e test asserts they agree on name, plugins and version.
- **An `archive` source** — a zip of `marketplace/plugins/simitless/` served
  from the same domain, needing neither git nor npm on the reader's machine.
  That is the one shape that works *before* the repository is public. It is not
  built, because nothing is being announced yet; it is half an hour of work the
  day that changes.

**The MCP server must be in `.mcp.json`, not inline in `plugin.json`.** The
documentation offers both spellings; only the file is read. Inline, the plugin
installs and looks complete and `claude plugin details` quietly reports
`MCP servers (0)`. Verified both ways round.

### Before shipping a change to it

```sh
claude plugin validate --strict marketplace/plugins/simitless
claude plugin validate .

# and actually install it, into a config dir that is not yours
CLAUDE_CONFIG_DIR=$(mktemp -d) sh -c '
  claude plugin marketplace add "$PWD" &&
  claude plugin install simitless@simitless --config url=https://example.test --config token=sim_x &&
  claude plugin details simitless@simitless'
```

(`marketplace add` wants `owner/repo`, a URL, or a path it recognises as one —
a bare `.` is refused, so pass `"$PWD"`.)

Both halves earned their place. `validate` runs the same loader Claude Code
uses at runtime, and it is what caught the skill's frontmatter failing to parse
— which had been dropping the description, the entire trigger, since the day it
was written. `details` prints the component inventory (one skill, one MCP
server), and that is what caught the `.mcp.json` requirement: a component
silently not picked up shows up nowhere else, least of all in a file that reads
correctly.

The API promises the skill makes are asserted by
`tests/e2e/specs/skill-build-with-simitless.spec.ts`, which also parses the
frontmatter and compares the two catalogues. Run it before shipping a change to
the skill: a skill that documents an endpoint the deployment no longer has is
worse than no skill.

### The order

Two dependencies, and they run the other way from how they were built:

1. **`@simitless/mcp-server` on npm.** The plugin's MCP server runs `npx -y
   @simitless/mcp-server`; until that package exists the skill half installs
   and works and the MCP half fails with a package-not-found. If the plugin has
   to go first, ship a version with no `.mcp.json` and add it back in the next
   one — a broken server in a fresh install is a worse first impression than a
   missing one.
2. **This repository being public.** Everything else is already in place, so
   the day it opens, `/plugin marketplace add Simitless/openSimitless` works with no
   further step.

---

## Deploying the application

```sh
cp .env.example .env    # POSTGRES_PASSWORD, DOMAIN, BETTER_AUTH_SECRET at minimum
docker compose -f docker-compose.prod.yml up -d --build
```

Caddy terminates TLS for `DOMAIN` (automatic certificates for public names),
serves the built web app, and proxies `/api`, `/ws` and `/files` to the server.
The one-shot `migrate` service applies pending workspace-schema migrations —
in the shared data database and every dedicated one — and must exit 0 before
the server starts; the server applies the control-plane migrations itself on
boot.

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

Forward-only, one file per change under `apps/server/src/db/migrations/`.
Control-plane files are applied by the server on boot; data-plane files — one
run per workspace schema — by the deploy step (`pnpm db:migrate`, or the
`migrate` service in `docker-compose.prod.yml`), because a boot that grew with
the number of tenants would make every restart slower than the last. A
deployment that does not use the compose file must run that step itself,
before the new servers take traffic. There is no down-migration machinery and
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
