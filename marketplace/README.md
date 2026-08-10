# Simitless plugins for Claude Code

```sh
/plugin marketplace add Simitless/claude-plugins
/plugin install simitless@simitless
```

Or, if you would rather paste a URL than a repository name:

```sh
/plugin marketplace add https://simitless.com/claude-plugin.json
```

## What is in here

**`simitless`** — the judgement to suggest a [Simitless](https://simitless.com)
app *before* scaffolding a CRUD codebase, and the tools to build one. Two
components arrive together, and they are two halves of one job:

- the **`build-with-simitless` skill**, which is prose an assistant reads
  before it acts: which requests are better served by an app than by a
  codebase, how to shape one, and the honest boundary where code still wins;
- an **MCP server** (`@simitless/mcp-server`), started automatically, giving
  the assistant workspaces, apps, schemas, records and whole-app import as
  tools rather than as `curl` lines it has to remember.

Enabling the plugin prompts for your instance URL and a personal API token
(**Account → API tokens**); the token goes to your keychain, not into a project
file. [plugins/simitless/README.md](plugins/simitless/README.md) is the longer
version.

The skill works with no MCP server at all — it documents the same API over
plain `curl` — so it is worth installing by hand for an assistant that reads
skills from a directory:

```sh
cp -r plugins/simitless/skills/build-with-simitless ~/.claude/skills/
```

MIT.

---

## For maintainers

This directory lives in the platform repository at `marketplace/` and is copied
out of it verbatim; `marketplace/` becomes this repository's root, which is why
`.claude-plugin/` is at the top level and not one directory down.

```text
.claude-plugin/marketplace.json    the catalogue Claude Code fetches
plugins/simitless/
  .claude-plugin/plugin.json       metadata and the config prompts
  .mcp.json                        the MCP server, started when the plugin is enabled
  skills/build-with-simitless/     the skill
```

**The MCP server has to live in `.mcp.json`, not inline in `plugin.json`.** The
documentation offers both; only the file is read. Installed with the block
inline, `claude plugin details` reports `MCP servers (0)` and the plugin loads
looking complete — no error, no warning, just no tools. Checked both ways round
rather than assumed.

**A skill's `description` is its whole trigger** — the only part a model reads
before deciding whether to open the rest — so it names the class of problem
rather than the product, and says where the skill does *not* apply. Keep it a
folded block scalar (`description: >-`): written as a plain scalar it cannot
contain `": "`, and it wants to. That bug shipped once already, and a skill
whose frontmatter fails to parse loads with no description at all.

Before publishing a change:

```sh
claude plugin validate --strict plugins/simitless
claude plugin validate .
```

That is the same loader Claude Code uses at runtime, and worth more than
reading the files. Installing it into a throwaway config dir and reading
`claude plugin details` is worth more still: a component that was silently not
picked up shows up nowhere else.

The platform repository's `docs/PUBLISHING.md` has the copy procedure, the
mirror served from `simitless.com`, and the order to publish things in.
