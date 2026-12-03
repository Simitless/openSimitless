---
name: ship
description: Run the full pre-merge verification gate for the Simitless Platform repo — reset the database, typecheck, lint, unit tests, the full Playwright e2e suite from a clean slate, then commit and push with the numbers recorded. Use this whenever finishing a piece of work in this repo, and whenever the user says ship it, verify, run the checks, run the full suite, is this ready to merge, or asks for a PR — CI takes about an hour and runs after the push, so this local sequence is the gate you can act on, and skipping the database reset silently produces false failures.
---

# Shipping a change

CI runs on every pull request, takes up to an hour on one worker, and starts
after the push. This local sequence is what tells you a change works *before*
anybody is waiting on it, and the numbers it produces belong in the commit
message and the PR body beside the green tick, not instead of it. After
pushing, look at the PR's checks: CI is slower and holds more workspaces than
a local run, its `localhost` is a different address, and it has caught what a
local run did not.

**CI has stopped twice** (2026-08-07 for three months; 2026-11-19 to the
end of that month), each time because the org was out of Actions credit: every job
dies in a second or two with no runner. While that lasts this sequence is not
the first opinion but the only one, so it includes what CI does for it: the
production build (step 2) and the four checks on the pull request itself
(step 3c). `CLAUDE.md`, "The test gate", has the table and the signature.

Run the steps in order. Each one is cheap compared to the one after it, so a
failure early saves the expensive step.

## 1. Reset the database

```sh
su postgres -c "psql -p 5433 -c 'DROP DATABASE simitless_data' -c 'DROP DATABASE simitless_control' \
  -c 'CREATE DATABASE simitless_control OWNER simitless' -c 'CREATE DATABASE simitless_data OWNER simitless'"
pnpm db:migrate
pnpm install --frozen-lockfile
```

`pnpm install` because the session's own install happened at whatever branch it
started on. A branch that adds a dependency has none of it, and the suite then
dies at *import* — `Cannot find package '@axe-core/playwright'` — fifteen
minutes in, at the first spec that needs it, reading exactly like a broken spec.

**Do this even if you reset an hour ago, and even for a re-run of a suite you
just ran.** Every spec leaves a workspace schema behind and nothing collects
them; one pass leaves around 380, which is already enough to push the next pass
into the timeout band. This is the single most expensive thing to get wrong,
because a bloated database does not announce itself. It presents as ordinary
60-second timeouts, an empty dropdown, a locator that never appears — and at the
far end as the API server dying mid-run with `socket hang up` and
`ECONNREFUSED`. Every one of those reads as a real regression and sends you
looking for a code cause that does not exist. If a run takes roughly double the
usual wall clock, suspect this before suspecting the diff.

Also check that no `pnpm dev` is running (`pgrep -af "pnpm dev|vite"`).
`reuseExistingServer` is on outside CI, so a dev server you left up gets used
instead of the one `playwright.config.ts` configures — and it carries none of
the environment the suite needs, so every spec that signs up an account fails at
the door. Hundreds of failures, none of them real.

## 2. The cheap checks

```sh
pnpm format
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

`pnpm build` was CI's alone until 2026-11-19 and nobody ran it here. It is the
only step that bundles the web app the way a deployment does, so it is the
only one that sees an import that works in the dev server and not in a build.

`pnpm format` first, because the pre-commit hook formats anyway and a
diff-after-commit is noise. Redirect long output to a file and echo the exit
code rather than piping into `head` — buffered pipelines have swallowed the
output of these commands before, which reads as an empty pass.

Three failures here are usually not what they look like:

- **A missing locale.** Every English UI string needs all twelve. Use the
  `i18n-key` skill rather than editing twelve files by hand.
- **An undocumented config key.** `config.test.ts` compares the env schema with
  `.env.example` and fails on any key the file does not mention.
- **A changed field-kind count.** `plugins.test.ts` locks the registry by name
  and number on purpose; update the list in the same commit.

## 3. The full e2e suite

```sh
cd tests/e2e && pnpm exec playwright test
```

From `tests/e2e` — running it from the repo root picks up the root Playwright
and reports "No tests found" or "test() called here", which is a wrong cwd
rather than a broken spec.

If the browser fails to launch with `Executable doesn't exist at …`, the
sandbox's Chromium does not match the build Playwright expects. Point at the
installed one instead of downloading another:
`PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm exec playwright test`.
This is an environment mismatch, not a regression — it fails every browser spec
at once, in about a millisecond each, which is the signature.

Expect roughly 8–11 minutes. Note the passed/failed counts and the wall clock;
they go in the commit message.

## 3b. Read the server's error log

A green suite is not the same as a run with no errors. Every spec asserts the
status *it* cares about, and a `500` satisfies "this request fails" exactly as
well as the `502` the platform meant — so a route reporting somebody else's
outage as an internal fault passes every test it has, forever.

The log the platform already keeps is the way to see them:

```sh
su postgres -c "psql -p 5433 -d simitless_control -x -c \
  'SELECT method, path, message, at FROM error_log ORDER BY at'"
```

**Expect zero rows.** Anything in there is an unexpected 500 the suite provoked
and no spec noticed. Read each one and decide which of three it is:

- **A bug in this platform** — fix it; that is what the log is for.
- **An upstream or client failure reported as ours** — it needs a `statusCode`
  so the handler answers `502`/`504`/`409` instead, and stops recording it.
  OPERATIONS.md §Monitoring has the table of which is which.
- **A spec deliberately provoking a genuine internal error** — rare, and worth
  a comment in the spec saying so, because the next person to run this will
  otherwise re-investigate it.

This sweep found three bugs on its first run (2026-09-03), all of the second
kind, all behind a 523/523 pass. It costs one query.

## 3c. The checks on the pull request itself

```sh
scripts/process-checks.sh "<the pull request's title>"
```

Title, commits, secrets and size: what `.github/workflows/process.yml` runs,
run here. It uses the workflow's own gitleaks version and its own size count,
so it cannot drift from them. Run it after the last commit, since it reads
the commits. If the change is over the size limit, pass the description as a
third argument (`origin/main description.md`) so the "Why this size" section
is read.

Skip this only when CI is running, where it is the same four checks a minute
after the push.

**For a change to the server or to anything read across workspaces**, also run
the suite the way CI did, from a clean database:

```sh
cd tests/e2e && CI=true pnpm exec playwright test --workers=1
```

One worker and every workspace of the run in one database, which is where a
fault that is merely slow per workspace shows up (`/sitemap.xml`, 2026-11-16).
About twenty minutes here. `CI=true` turns on one retry, so look for `flaky` in the
summary as well as `failed`.

**On a failure, re-run only the failing spec** — after another database reset if
the run was long. Two specs have been genuinely flaky in the past and both were
selecting from an asynchronously-populated `<select>`; `selectWhenReady` in
`tests/e2e/specs/helpers.ts` exists for that and fails in seconds with a useful
message instead of burning the full 60-second budget.

## 4. Commit and push

The subject line is a Conventional Commit — `type(scope): imperative summary`,
lowercase, 72 characters or fewer — and the `commit-msg` hook refuses anything
else. Under it, write the body as prose that explains **why**, in the voice of
the repo's history: what the change is for, which alternatives were rejected and
on what grounds, and what it deliberately does not do. `git log` is where this
project keeps its reasoning; a one-line summary throws that away. Close with the
suite numbers:

```
Full suite: 394/394 in 10.8 min from a fresh database.
```

Then:

```sh
git push -u origin <branch>
```

Retry only on network errors, with exponential backoff (2s, 4s, 8s, 16s). Never
push to `main`.

**The pull request already exists**: it was opened as a draft, before the first
line of code, to claim the work (CLAUDE.md, "Git, and how work is claimed"). Now
fill in the rest of `.github/pull_request_template.md` under its Claim block —
what and why, how it was tested, and separately what was not — and mark it ready
once the required checks are green. While CI is not running, "green" is this
sequence having passed: say so in a comment on the pull request, with a line
per check, because the marks GitHub shows will all be red. End the body with the attribution footer —

```
---
_Generated by [Claude Code](https://claude.ai/code)_
```

## Reporting back

Say what actually happened: the counts, the wall clock, **the error-log row
count**, and anything skipped or still failing. If part of the gate did not
run, say which part and why — a report that implies a clean run when one step
was skipped is worse than no report, because it is the thing a reviewer trusts
instead of looking.

"530/530, error log empty" is the whole report when it goes well. Reporting
only the first half is how a run with three unexplained 500s in it gets called
clean.
