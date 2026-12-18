# Integrations: connecting Simitless to n8n (and similar tools)

M45's "bridge instead of embed" decision ([DECISIONS.md](DECISIONS.md#m45--workflows-visual-editor--the-n8n-question)):
n8n is fair-code, not OSI-licensed, and embedding it would compromise both
this platform's AGPL story and its self-hosting simplicity. Instead, three
existing primitives make n8n (or Zapier, Make, IFTTT — anything that speaks
webhooks) a first-class *optional sidecar*. This page is the worked recipe;
none of the mechanisms below are n8n-specific, n8n is just the running
example.

## Outbound: a Simitless workflow calls n8n

Any workflow's action list can include **Call a webhook**, configured with
one URL. When the workflow fires it POSTs a JSON body —

```json
{ "workspaceId": "...", "appId": "...", "typeId": "...", "entryId": "...", "data": { "...": "..." } }
```

— to that URL. Point it at an n8n **Webhook** trigger node's Production URL
and every one of n8n's ~400 nodes becomes reachable from a Simitless
trigger (entry created/updated, schedule) with no code on either side.

Every call is logged either way it goes (status code or error), visible to
workspace admins under **Admin → Webhook calls** — the place to check first
when "n8n didn't receive it" or "n8n received it but nothing happened."

**The SSRF guard applies.** Outbound calls refuse anything that isn't a
public `http(s)` host (`plugins/connector-http`'s `assertPublicUrl`) —
private IPs, `localhost`, link-local addresses. An n8n instance on
n8n.cloud or a properly publicly-reachable self-hosted deployment works;
one running on `localhost` next to a self-hosted Simitless does not, unless
it is reachable through a public hostname (a tunnel, or both containers on
the same public network). This is deliberate: on a mutualized host, an
unrestricted "call any URL" action turns every workspace into a probe of
the internal network.

## Inbound: n8n calls Simitless

Open a table's **Schema** panel → **Inbound webhook** section. Map the
incoming JSON keys you expect (dot-paths like `customer.email` reach nested
values) to this table's fields, optionally pick one mapped field as the
**match field**, and create the webhook. The panel shows the resulting URL
once minted — `/api/hooks/<workspaceId>/<secret>` — the secret in the URL
*is* the authorisation, nothing else is checked.

In n8n, an **HTTP Request** node (POST, JSON body) pointed at that URL
delivers one record per call:

- Every key in your mapping that the payload actually included becomes a
  field value; keys you didn't map, and keys the sender adds later, are
  silently ignored — an n8n workflow that starts sending an extra property
  never breaks the integration.
- With a match field configured, a delivery whose value there already
  exists **updates** that record instead of creating another — the
  difference between a sync and a pile of duplicates. Only fields you
  mapped can be picked as the match field: a value nothing ever maps into
  it never repeats, so the "does this already exist" lookup would never
  fire.
- The response is `{ ok: true, action: "created" | "updated", entryId }`
  on success, or a `4xx` with an `error`/`errors` field otherwise — normal
  field validation, quota and unique-constraint checks all still apply. A
  hook is not a bypass.

Rotating mints a new secret and the old URL stops answering immediately;
revoking removes it outright. Both count as schema changes and require the
`schema.edit` capability, same as adding a field.

## The rest of the surface: personal API tokens

The two mechanisms above cover "one event out, one record in" — the shape
most automations need. For anything wider (listing records, running a
report, touching a second table mid-workflow), mint a personal API token
from **Account → API tokens** and use n8n's HTTP Request node with
`Authorization: Bearer sim_…` against the full REST API (documented at
`/api/docs`, this platform's own rendered OpenAPI reference — see
ROADMAP.md item 3). A token can be scoped to one workspace and made
read-only, so an n8n workflow only holds the access it actually needs.

## Building apps from an LLM

Two surfaces, both over the same REST API and the same personal token.

**The MCP server** (`packages/mcp-server`) exposes the instance to any
MCP-speaking client as thirteen tools — list workspaces and apps, read a
schema, list the field kinds *this deployment registers*, import a whole app
definition, and CRUD records. Point it at an instance with two environment
variables:

```json
{ "mcpServers": { "simitless": {
    "command": "npx", "args": ["-y", "@simitless/mcp-server"],
    "env": { "SIMITLESS_URL": "https://your-instance", "SIMITLESS_TOKEN": "sim_…" } } } }
```

**The `build-with-simitless` skill**
(`marketplace/plugins/simitless/skills/build-with-simitless/`) is the other
half, and the one that decides whether an LLM reaches for any of this at all:
prose a model reads before it starts scaffolding a CRUD codebase, telling it
when a Simitless app is the better answer, how to design one, and how to build
it in a single `import` call. It works over plain `curl` when no MCP server is
configured, so it costs a token and nothing else to try.

Claude Code gets both in one step, which is the point of the plugin: `/plugin
marketplace add Simitless/openSimitless` then `/plugin install
simitless@simitless` installs the skill *and* registers the MCP server above,
prompting for the URL and token rather than asking anybody to edit a config
file. [marketplace/README.md](../marketplace/README.md) is the layout.

`skill-build-with-simitless.spec.ts` walks that skill end to end over a
cookie-less bearer context — every endpoint, config shape and refusal message
it promises. Prose nobody executes rots; that spec is the copy that fails
loudly.

## What this is not

- **Not a published n8n community node.** There is no `n8n-nodes-simitless`
  package — the HTTP Request node plus the two mechanisms above are the
  integration surface today. A dedicated node is a reasonable future step
  if demand shows up, not something this page pretends already exists.
- **Not the visual workflow editor.** M45's other half — a canvas/steps UI
  over trigger → action chains — is separate work and remains open; this
  page is about the bridge to an external tool, not the native engine's own
  editor.
