# The Claude Code plugin

`plugins/simitless/` is a Claude Code plugin. The catalogue that lists it is
`.claude-plugin/marketplace.json` **at the repository root**, because that is
where Claude Code looks when somebody adds a git repository as a marketplace:

```sh
/plugin marketplace add Simitless/openSimitless
/plugin install simitless@simitless
```

```text
/.claude-plugin/marketplace.json      the catalogue — repo root, not this directory
marketplace/plugins/simitless/
  .claude-plugin/plugin.json          metadata and the config prompts
  .mcp.json                           the MCP server, started when the plugin is enabled
  skills/build-with-simitless/        the skill
```

## Why it lives in this repository

The obvious alternative was a small public repository holding only this. It is
not needed: this repository goes public at release, a marketplace clone of it
costs about 5 MB packed, and one repository means the plugin cannot drift from
the API it documents — the same commit that changes an endpoint changes the
skill that promises it, and the same gate runs over both.

The cost is that the plugin cannot be installed from GitHub until this
repository is public. `apps/web/public/claude-plugin.json` covers part of that
window: it is a second catalogue, served from `simitless.com/claude-plugin.json`,
which anybody can add by URL. A URL-added marketplace downloads *only* that
file, so it cannot use the relative plugin path this one uses — it names this
repository as a `git-subdir` source instead, and so it too starts working the
day the repository opens. If the skill has to reach people before then, the way
to do it is an `archive` source: a zip of `plugins/simitless/` served from the
same domain, which needs neither git nor npm on the reader's machine.

The two catalogues can disagree, so an e2e test asserts they agree on name,
plugin list and version.

## Two things that are easy to get wrong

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
whose frontmatter fails to parse loads with no description at all, which is the
same as not being installed.

## Checking a change

```sh
claude plugin validate --strict marketplace/plugins/simitless
claude plugin validate .

# and install it, into a config dir that is not yours
CLAUDE_CONFIG_DIR=$(mktemp -d) sh -c '
  claude plugin marketplace add "$PWD" &&
  claude plugin install simitless@simitless --config url=https://example.test --config token=sim_x &&
  claude plugin details simitless@simitless'
```

`validate` runs the same loader Claude Code uses, and `details` prints the
component inventory — one skill, one MCP server. Between them they caught both
bugs above; neither was visible in a file that reads perfectly.

`tests/e2e/specs/skill-build-with-simitless.spec.ts` walks every API promise
the skill makes against a live instance, parses its frontmatter, and compares
the two catalogues.

## Installing the skill on its own

The skill works with no MCP server — it documents the same API over plain
`curl` — so it is worth installing by hand for an assistant that reads skills
from a directory:

```sh
cp -r marketplace/plugins/simitless/skills/build-with-simitless ~/.claude/skills/
```
