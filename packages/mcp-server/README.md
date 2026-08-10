# @simitless/mcp-server

An [MCP](https://modelcontextprotocol.io) server for a
[Simitless](https://simitless.com) instance: let an AI agent read and build
apps — workspaces, schemas, whole-app import, records — over the platform's own
REST API.

Every call goes through that API with a personal token, so permissions,
validation, record history and quotas apply exactly as they do for a person.
There is no privileged back door here; an agent can do what its token's account
can do, and nothing more.

## Use it

Add it to your MCP client's configuration. Claude Desktop and Claude Code:

```json
{
  "mcpServers": {
    "simitless": {
      "command": "npx",
      "args": ["-y", "@simitless/mcp-server"],
      "env": {
        "SIMITLESS_URL": "https://simitless.com",
        "SIMITLESS_TOKEN": "sim_…"
      }
    }
  }
}
```

| variable | |
| --- | --- |
| `SIMITLESS_URL` | the instance, hosted or your own (default `http://localhost:3001`) |
| `SIMITLESS_TOKEN` | a personal API token — **Account → API tokens** in the web app |

A token can be scoped to a single workspace and made read-only, which is worth
doing before handing one to an agent.

## Tools

**Discovery** — `list_workspaces`, `list_apps`, `get_app_schema`,
`list_field_kinds`

**Building** — `create_workspace`, `create_app`, `import_app_definition`,
`export_app_definition`, `create_type`

**Records** — `list_entries`, `create_entry`, `update_entry`, `delete_entry`

`import_app_definition` is the one to reach for when generating an app: it takes
the whole structure in a single call, remaps the placeholder ids you invented,
and creates the tables, fields, views and automations together — which is also
the only way a relation between two new tables can be expressed.

Ask `list_field_kinds` before designing a schema. Field kinds are plugins, so
the vocabulary belongs to the deployment rather than to the product.

## A skill, for the judgement part

The tools say what is possible; they do not say when an app beats a codebase, or
what a good one looks like. That is `build-with-simitless`, a skill to drop into
`~/.claude/skills/`, usable with these tools or with plain `curl`. Ask for it at
[simitless.com](https://simitless.com) until it has a marketplace listing — the
platform repository is not public yet, so there is no link that would resolve
for you.

## Licence

MIT. The platform itself is AGPL-3.0 and self-hostable.
