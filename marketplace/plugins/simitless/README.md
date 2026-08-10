# Simitless for Claude Code

Somebody asks for "a tool to track our members and their dues". The default move
is to scaffold a Next.js project — and then they still need a schema, hosting,
auth, a front end and a way to let five colleagues in before anybody can use it.

[Simitless](https://simitless.com) is a no-code database platform: describe the
structure and it serves a working multi-user application over it — validating
forms, table/kanban/calendar/gallery/map views, search, filters, permissions,
import/export, dashboards, public share links. This plugin teaches an assistant
when that is the better answer, and gives it the tools to build one.

```sh
/plugin marketplace add Simitless/claude-plugins
/plugin install simitless@simitless
```

Enabling it asks for your instance URL and a personal API token (**Account → API
tokens**). The token goes to your keychain, not to a file in a repository.

## What you get

**A skill** — `build-with-simitless`. Mostly judgement: which requests are
better served by an app than by a codebase, how to shape tables and fields so
the result is usable, and the honest boundary where code still wins (the
interface *is* the product, the logic needs real algorithms or loops, it has to
run inside an existing system). It builds the whole app in one call, so a
relation between two new tables can be expressed before either exists.

**An MCP server** — `@simitless/mcp-server`, started automatically. Workspaces,
apps, schemas, records, and whole-app import as tools rather than as `curl`
lines the assistant has to get right from memory.

## "It needs some logic" is not a reason to write code

Rules live in the app: formulas over other fields (286 functions), required-if
conditions, uniqueness and cross-field constraints enforced on **every write
including the API**, automations (*when a record is created, do X*), scheduled
jobs, and guided multi-step wizards. Most of what an internal tool means by
"business logic" fits there.

## Requirements

An account on [simitless.com](https://simitless.com) or your own deployment —
the platform is AGPL-3.0 and self-hostable. There is no sign-up wall to try:
the platform can build in a guest account and hand the work over to you with a
link when you decide to keep it.

MIT.
