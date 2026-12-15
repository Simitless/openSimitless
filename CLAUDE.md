# Working in this repo

Notes for an AI agent (or a new human) working on Simitless Platform. This file
is only the things that are expensive to rediscover — everything else lives in
`README.md` and `docs/`, and this points at them rather than repeating them.

## What this is

A low-code/no-code app platform, rebooted from a Meteor codebase that ran for a
decade. **The legacy source is archived in-repo at `legacy/simitless-pro/`** and
it is the authority on what a ported feature did. Read it before building
anything with a legacy counterpart — this project's own review found the *docs*
wrong three times (formulas and workflows were both misread from documentation;
a B15 file citation named a file that never existed) and the source right every
time. `docs/LEGACY-COVERAGE.md` is the feature-by-feature map.

Monorepo: `apps/server` (Fastify + Drizzle), `apps/web` (React + TanStack),
`packages/{core,plugin-sdk,templates,mcp-server}`, and 56 plugins under
`plugins/`. Almost everything user-facing is a plugin — field kinds, views,
exporters, importers, connectors, workflow steps, widgets, email transports.
Adding a capability usually means adding a plugin, not editing the core.

## The test gate

**CI runs on every pull request and on every push to `main`**: a `checks`
job (format, lint, typecheck, unit tests, build; about seven minutes) and an
`e2e` job (the whole Playwright suite on **one worker**, thirty to fifty-five
minutes). A `test` job gathers the two into the one name the branch ruleset
requires, and `process.yml` adds four checks on the pull request itself: its
title, its commits, secrets, and its size. A red ✗ means something: read the
job.

Three things about reading a CI failure:

- **The `e2e` job's log ends with the database container's own log.** The
  suite's result is above that, not at the bottom: search the log for
  `passed (`.
- **CI is slower than here and holds more.** One worker, a shared runner, and
  by the last specs the database carries every workspace the run has made —
  some seven hundred. Something that is merely slow per workspace passes
  locally and times out there. That is how `/sitemap.xml` was found opening a
  connection per workspace (2026-11-16), and it was a fault in the product, not
  in the test.
- **`localhost` is not the same address there.** A sandbox like this one has
  no IPv6 at all, so `localhost` can only be `127.0.0.1`; on a runner it is
  `::1` first. Anything that listens on "localhost" and is then reached as
  `127.0.0.1` works here and is refused there. The suite does exactly that —
  `127.0.0.1:5173` is its second host, standing in for a custom domain — and
  on the first day those tests met a runner (2026-12-03) `e2e` failed on
  `main`'s own tree with `ERR_CONNECTION_REFUSED`. `playwright.config.ts`
  now names the address the web server listens on. A new server the suite
  starts wants the same.

To see the second of those in twenty minutes here rather than in fifty there
— for a change to the server, to anything read across workspaces, or to
anything that could be slow per workspace — run the suite CI's way before
pushing, from a clean database:

```sh
cd tests/e2e && CI=true pnpm exec playwright test --workers=1
```

`CI=true` also turns on the one retry CI has, so read the summary for `flaky`
as well as `failed`.

**CI has stopped twice, and the signature is always the same**: every job
ends a second or two after it starts, with no runner and no log, on pull
requests and on `main` alike. The org's Actions minutes ran out on 2026-08-07
for three months, and again from 2026-11-19 to the end of that month; old
commits and comments were written then and say so. Seconds, not minutes, and
`main` failing the same way, is the account and not the code: do not look for
the cause in the diff, do not re-run a job more than once to confirm it, and
do not push anything to kick it.

While that lasts, the local gate is the gate, by the owner's decision
(2026-11-19), and it has to cover everything CI covers:

| CI does | Here |
| --- | --- |
| `checks`: format, lint, typecheck, unit tests | `pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test` |
| `checks`: build | `pnpm build` |
| `e2e` | the full Playwright suite from a clean database |
| `process / title`, `commits`, `secrets`, `size` | `scripts/process-checks.sh "<the pull request's title>"` |

A pull request finished during an outage says in a comment which of these
were run here, with their results: that comment stands in for the marks CI
cannot give it. The red marks stay on the pull request; nothing can clear
them. When a run takes minutes again,
CI is back — and the first run after an outage is the first time everything
written during it has met a runner, so expect it to find something.

**A local full run is what you do before pushing**, with CI or without: it
takes twelve minutes rather than fifty-five, and it is the only run you can
look inside.
Six things about it will cost you an afternoon if you meet them without
warning:

1. **Reset the database before every full run, including a re-run of one you
   just did.** Each spec leaves a workspace schema behind and nothing collects
   them; a single pass leaves ~380, which is already enough to put the next pass
   into the timeout band. A bloated database does not announce itself — it
   presents as ordinary 60-second timeouts, an empty dropdown, a locator that
   never appears, and (at the far end) as the API server *dying mid-run* with
   `socket hang up`. All of it reads as a real regression. Roughly double the
   usual wall clock is the tell.
2. **Stop your own dev servers first.** `reuseExistingServer` is on outside CI,
   so a running `pnpm dev` gets used instead of the one `playwright.config.ts`
   configures — and yours has none of the environment the suite needs. Every
   spec that signs up an account then fails at the door.
3. **A wall clock compared against a number from earlier in the day is not a
   measurement.** The sandbox's throughput moves on its own: the same suite,
   same commit, ran 8.7 minutes one morning and 12.6 the same afternoon. That
   is the *identical* tell as a bloated database above and has no remedy at
   all, so before concluding that a change slowed the gate down, re-run the
   base you are comparing against. Two runs were spent optimising a listener
   that had never cost anything.
4. **`pnpm install` after changing branch.** The session hook installs once, at
   the branch it starts on; a branch that adds a dependency then has none, and
   the suite dies at *import* with `Cannot find package` — after the fifteen
   minutes it took to reach the spec that needs it. Reads as a broken spec and
   is a missing `node_modules`.

5. **A cloud container is suspended between turns and its processes do not
   come back.** The filesystem survives, so the database is intact but Postgres
   is not running when the next message arrives, and the SessionStart hook does
   not fire again because the session never ended. It reads as six server tests
   failing with "Failed query", or as every e2e spec dying in forty milliseconds
   — both look like a regression. `.claude/hooks/ensure-db.sh` runs on every
   prompt and starts it if it is down; by hand, `pg_ctlcluster 16 main start`.
   Postgres's log says `not properly shut down; automatic recovery` when this
   was the cause.

6. **A unit test that fails once and passes alone has a cause; find it before
   running it again.** Two kinds have turned up. A timeout on the first run
   after the machine was idle was the five-second default, which is why every
   package now runs with thirty (below). A failed assertion was a real race:
   `jobLock.test.ts` terminated a database connection and at once expected its
   lock to be free, and `pg_terminate_backend(pid)` returns before the backend
   has gone — measured, the lock was still held in 18 of 300 immediate checks.
   The end-to-end suite has had the same: a two-factor test that failed once
   was the sign-in form throwing away what was typed (B141).

The `/ship` skill runs the whole gate in order. Use it rather than reassembling
the sequence by hand.

In sandboxes whose installed Chromium does not match the build Playwright
expects (`Executable doesn't exist at …`), point at the installed one:
`PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome`. README §Tests has the detail.

## Things that fail the build for reasons you would not guess

- **A new English UI string needs all 12 locales.** `i18n.test.ts` asserts that
  every key in `en.ts` exists in every other dictionary, that no dictionary has
  a key English lacks, that `{placeholders}` match, and that no value is empty.
  Use the `/i18n-key` skill; hand-editing twelve files is how one gets missed.
- **A new config key needs documenting in `.env.example`.** `config.test.ts`
  compares the two and fails on any key the file does not mention.
- **A new field kind changes a count.** `plugins.test.ts` locks the registered
  kinds by name and number, deliberately — a kind appearing or vanishing without
  anybody noticing is exactly what it is there to catch. Update the list in the
  same commit.
- **A new package's `test` script needs `--testTimeout=30000`.** `gate.test.ts`
  reads every package's test command and fails on one that runs vitest
  without it. The runner's default is five seconds, and the first `pnpm test`
  after this machine has been idle can make a 28 ms test take six: three
  different tests timed out that way in the last week of November 2026, each
  in code the change at hand had not touched, each passing when run again. A
  limit is there to catch a test that hangs, and thirty seconds still does.

## House style

**Comments explain why, not what.** The code says what it does; a comment earns
its place by recording the reasoning, the alternative that was rejected, or the
bug that would otherwise come back. Match the density and voice of the file
you are in. This matters more here than in most codebases: a great deal of the
design reasoning lives in comments and in `docs/`, and it is the only reason a
later reader can tell a deliberate choice from an accident.

Prefer a pure function plus a thin caller over logic embedded in a route — the
pure half gets unit tests, and the route keeps only what genuinely needs a
database. `modules/legacyImport.ts` beside `routes/legacyImport.ts` is the shape.

Keep model identifiers out of the *prose* — a comment, a doc or a commit body
that names the model that wrote it dates itself and tells a later reader
nothing they can act on. The **attribution trailers** are the exception and are
set by the harness, not by this file: whatever `Co-Authored-By` and footer the
session is told to use, use it verbatim. This paragraph used to forbid both,
which put it in direct conflict with the harness the day the trailer format
changed.

## Where the reasoning lives

| Question | Read |
| --- | --- |
| What exists, and what proves it | `docs/FEATURES.md` |
| What is planned, and still open | `docs/ROADMAP.md` |
| What each shipped piece of work decided, and why | `docs/DECISIONS.md` |
| Pricing, tiers, and what the platform owes the commercial build | `docs/COMMERCIAL.md` |
| Where the product stands, what is missing, what would put it ahead | `docs/POSITION.md` |
| The plan for the next month, and what would stop it | `docs/LAUNCH.md` |
| How records are stored (schema per workspace, table per type, storage keys) | `docs/DESIGN-STORAGE.md` |
| How field kinds are declared and validated | `docs/DESIGN-FIELD-TYPES.md` |
| Running it: env vars, storage, backups, telemetry, AI tiers | `docs/OPERATIONS.md` |
| Standing it up, upgrading it, and the backup drill | `docs/SELF-HOSTING.md` |
| What the legacy platform did | `docs/LEGACY-COVERAGE.md` + `legacy/simitless-pro/` |
| Ids, and why they are typed | `docs/IDS.md` |
| Shipping an artefact: npm, skills, deploys | `docs/PUBLISHING.md` |
| What the AI does, its tiers, and its honest risks | `docs/AI.md` |
| Which legacy module became what, module by module | `docs/ARCHITECTURE.md` + `docs/SCHEMA-MAP.md` |
| How co-editing, locks and presence fit together | `docs/COLLAB-EDITING.md` |
| The 286 formula functions, by category | `docs/FORMULA-FUNCTIONS.md` |
| Wiring it to n8n and friends | `docs/INTEGRATIONS.md` |
| Enrichment providers and their credentials | `docs/ENRICHMENT-SERVICES.md` |

`docs/PARITY-AUDIT.md` is deliberately **not** in that list: it is a dated
2026-07-18 audit, superseded by `LEGACY-COVERAGE.md`, kept for its milestone
history. Read it as a record of what was true then, never as a description of
now. `docs/DECISIONS.md` is the same kind of file and reads the same way:
every section in it was written when that work shipped and says what it
decided *then*, so it is history rather than a description of today. It was
split out of `ROADMAP.md` on 2026-08-23, which is why older commits and
comments cite ROADMAP sections that now live there.

Two storage facts worth knowing before touching records: each workspace gets its
own Postgres schema with **a table per type**, and record `data` is keyed by a
short **storage key** (`a`, `b`, …`aa`) rather than by field id — measured at
roughly half the table size. `modules/entries/storageEncoding.ts` translates,
and application code above it always speaks field ids.

## Git, and how work is claimed

This repo follows its owner's development process, and CI enforces the parts
a machine can check (`.github/workflows/process.yml`). Until 2026-11-16 this
section said something else — prose commit subjects, a `claude/<topic>`
branch, no pull request unless asked — and because a repo's own file wins,
that is what was done. The result was one branch reused for everything,
pull requests carrying six topics, and twice, commits pushed after a merge
that ended up in no pull request at all.

- **Start from an issue.** Find it, or open one with the Task form: outcome,
  acceptance criteria, likely scope.
- **Claim before writing code.** List the open draft pull requests — they are
  the board of who is doing what, and other agents may be working here. If
  nothing overlaps: branch from an up-to-date `main`, push an empty
  `chore: claim <description>` commit, and open a **draft** pull request
  whose body starts with the Claim block in
  `.github/pull_request_template.md`. Then list the drafts again; where two
  claims overlap, the lower number keeps it. One claim at a time, and stay
  inside the Scope it declares.
- **Branches** are `<type>/<short-description>`, one topic each, never `main`.
- **Commits are Conventional Commits**: `type(scope): imperative summary`,
  lowercase, 72 characters or fewer. Types: feat, fix, docs, refactor, perf,
  test, build, ci, chore, revert. **The body is unchanged**: prose that says
  why, which alternative was rejected and on what grounds, and what the
  change deliberately does not do. `git log` is where this project keeps its
  reasoning, and a subject line with a type in front of it does not replace
  that. The `commit-msg` hook refuses a subject that is not conventional, and
  `process / commits` checks every commit in a pull request. An issue number
  goes in a footer (`Refs: #12`), never in a sentence: commitlint reads a
  `#12` in the body as the start of the footers and warns about everything
  after it.
- **One topic per pull request**, 2,000 changed lines at most (lockfiles
  excluded), or its "Why this size" section filled in.
- **A draft is claimed work in progress; ready means the work is done.**
  Mark it ready when what its Claim set out to do is finished and the local
  gate has been run, without waiting for CI: the five required checks
  (`process / title`, `process / commits`, `process / secrets`,
  `process / size`, and `test`, which is green exactly when `checks` and
  `e2e` both are) report on the pull request themselves, and the ruleset
  holds the merge until they are green. A pull request still waiting on
  other work — a pin to move, another pull request to land first — stays a
  draft. This said "ready when the checks pass" until 2026-12-15, which
  held finished work in draft for the length of the e2e job and made the
  board of claims stop telling the owner what was done.
- **Never merge your own pull request.** Once review has started, add
  commits; do not rewrite what is there.
- Every comment posted to GitHub ends with the Claude Code attribution footer.

Three places where this repo does the process its own way, each on purpose:

- **Decision records are sections of `docs/DECISIONS.md`**, not one file per
  decision under `docs/decisions/`. Ninety-odd of them are already there and
  cited by number from code comments.

  **A record's number is the next one nobody holds, and the open pull
  requests hold numbers too.** Take it when you claim, not when you write the
  record: look at the highest `## B…` heading on `main` *and* in the diff of
  every open pull request, drafts included, take the one after, and say it in
  the Claim block's Task line so the next claim can see it. "The one after
  what is on `main`" is how two records came to be called B124 on 2026-11-26:
  one was in an open draft when the other was claimed, both merged, and
  thirty comments cited a number that meant two things. A number is not
  reused and not handed back; a gap is harmless.
- **Git hooks are husky's** (`.husky/`), not `pre-commit`'s. The two cannot
  both own the hooks directory, and husky was here first.
- **The process checks are a copy**, not a call to the shared workflow, for
  the reason at the top of `process.yml`.
