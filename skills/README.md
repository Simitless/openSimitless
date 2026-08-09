# Agent skills

Skills published *for users of other tools* — prose an LLM reads before it acts.
Unlike `.claude/skills/`, which is for people working on this repo, these are
meant to be copied out and used against a running Simitless instance.

| Skill | What it is for |
| --- | --- |
| [`build-with-simitless`](build-with-simitless/) | Building a working app on an instance — and knowing when that beats writing a CRUD codebase |

## Installing one

Copy the folder into wherever your assistant looks for skills — for Claude Code
that is `~/.claude/skills/` (yours alone) or a project's `.claude/skills/`
(shared with whoever clones it):

```sh
cp -r skills/build-with-simitless ~/.claude/skills/
```

It needs an instance URL and a personal API token (**Account → API tokens**);
`packages/mcp-server` offers the same surface as MCP tools if your client
prefers those.

## If you are editing one

A skill's **description** is the whole trigger: it is the only part a model
reads before deciding whether to open the rest, so it has to name the class of
problem rather than the product, and say where the skill does *not* apply. One
that grabs every adjacent request gets uninstalled.

The body's promises about the API are executed, not trusted —
`tests/e2e/specs/skill-build-with-simitless.spec.ts` walks the whole thing over
a bearer token. Change an endpoint or a config shape here and that spec is what
tells you the skill now lies.
