# AI integration — state and evolution

Written 2026-07 as the platform reached legacy parity. Covers what shipped
(the machine-access base), why app generation beats code generation on this
platform, and a phased roadmap including the long-standing goal of a
*learning* app-builder (non-LLM models trained on structured app data).

## 1. The machine-access base (M33 + M34)

**Personal API tokens** — every user can mint `sim_…` tokens (account page;
hash-stored, revocable, last-used tracking). A token authenticates the
**entire existing REST surface**: workspaces, apps, schema types, entries,
perspectives, dashboards, workflows, document templates, imports/exports.
Everything an agent does runs through the same validation, permissions,
quotas and audit history as a human — an agent literally cannot corrupt an
app in ways the UI couldn't.

**MCP server** (`@simitless/mcp-server`, MIT) — a stdio Model Context
Protocol server any MCP client (Claude Desktop, Claude Code, IDEs, other
agents) can mount:

```json
{ "mcpServers": { "simitless": {
    "command": "npx", "args": ["-y", "@simitless/mcp-server"],
    "env": { "SIMITLESS_URL": "https://your-instance",
             "SIMITLESS_TOKEN": "sim_…" } } } }
```

13 tools: `list_workspaces`, `list_apps`, `get_app_schema`,
`list_field_kinds`, `create_workspace`, `create_app`,
**`import_app_definition`** (a whole app in one call),
`export_app_definition`, `create_type`, `list_entries`, `create_entry`,
`update_entry`, `delete_entry`.

Verified end-to-end: an MCP session created a two-table app with a relation
and a `calculation` formula from one JSON definition, then inserted a record
whose computed field evaluated server-side.

## 2. Why generating apps beats generating code here

The verified example is the argument. The "Garden Log" app — two tables, a
relation, a computed field, validation, history, permissions, realtime UI,
i18n, exports, API — was **~40 lines of JSON** (≈1–2K tokens of LLM output).
The equivalent generated codebase is 10⁴–10⁵ tokens, plus a build pipeline,
plus nobody maintains it afterwards.

| | Generated code | Generated Simitless definition |
| --- | --- | --- |
| Output size | 10⁴–10⁵ tokens | ~10³ tokens |
| Correctness | must compile, run, be secured | schema-validated on import; invalid parts rejected field-by-field |
| Security | agent's responsibility | platform's: auth, ACL, quotas, sanitization already audited |
| Maintenance | rots immediately | platform upgrades carry every generated app forward |
| Iteration | regenerate/diff code | `export_app_definition` → edit → re-import, or targeted `create_type` calls |
| Determinism | low | high — small vocabulary (56 field kinds, 23 views) constrains the search space |

The last row is the key insight for the learning-system ambition: **a
Simitless app is a small, discrete, strongly-typed graph**, not free text.
That is exactly the kind of object classical ML can learn.

## 3. Roadmap

### Phase 0 — machine access (✅ M33/M34)
Tokens + MCP + the REST surface. Ships now; unlocks every third-party agent.

### Phase 1 — integrated assistant (✅ M35)
Shipped: per-workspace provider config (Anthropic or any OpenAI-compatible
endpoint incl. local Ollama/vLLM; key stored write-only), "Build with AI"
on the workspace page (prompt → dry-run schema preview → approve → the
ordinary audited import), and "Ask AI" on the app page (latest records,
field-ACL-scrubbed, framed as data-not-instructions). As designed:
- **App generation from a prompt** — assistant proposes a definition, the
  user sees a *preview of the schema* (tables/fields/views) and approves
  before import. Dry-run first, apply second; every write audit-logged as
  the acting user.
- **Ask your data** — natural language → filters/aggregations over
  `list_entries` and the stats endpoints, answered with citations to
  records.
- **Provider strategy**: BYO key (Anthropic/OpenAI) per workspace, or a
  local OpenAI-compatible endpoint (Ollama/vLLM) for self-hosters — no data
  leaves the instance unless the operator configures it. The key is
  write-only (reads return `hasKey`, never the value) and encrypted at rest
  under `CREDENTIALS_SECRET`, like app-SMTP passwords and workspace
  credentials. Hosted-pro can resell metered credits (🔒 billing side stays
  private).
  **Sovereign deployments** point the `openai-compatible` provider at
  self-hosted open-weight models (the Apache-2.0 **Mistral** line is a natural
  EU-origin fit) — prompts, record context and completions all stay inside the
  instance. Setup recipe in
  [OPERATIONS.md § Self-hosted AI](OPERATIONS.md#self-hosted-ai-data-sovereignty).

### Phase 2 — AI woven into the builder (✅ M36)
Shipped: NL→formula in the schema designer (constrained to the live
function library, dry-evaluated before returning), "Suggest fields"
(invalid kinds and duplicates filtered — the warm-up act for the Phase 3
student model), CSV import mapping proposal, and NL→workflow drafts
(validated against the real workflow schema and its table references, then
**returned** for the user to review and create through the ordinary
workflow endpoint — the assistant never writes one itself). All are dry
runs; the only writes go through the ordinary audited endpoints. As
designed:
- NL → **formula** ("price with 20% VAT" → `round({{price}} * 1.2, 2)`)
  and NL → **workflow** suggestions, validated by the existing parsers.
- **CSV import mapping**: propose column→field mapping + new-field kinds
  from the header + sample rows (the deserialize pipeline already exists).
- Schema autocomplete: "add the fields an `Invoices` table usually has".
- Cleanup suggestions: duplicates, inconsistent selects, empty-heavy fields.

### Phase 3 — the learning system (M37, the original vision)
The old blocker was data. Two things changed:
1. **The representation**: definitions are graphs over a 56-kind vocabulary
   — orders of magnitude more learnable than source code.
2. **LLMs as data factories**: an LLM can synthesize and label thousands of
   plausible app definitions per domain, bootstrapping the corpus the
   Bayesian/NN approach never had. Real usage (opt-in, anonymized schema
   telemetry: kind co-occurrence, naming, relation patterns — never user
   data) then corrects the synthetic prior.

Concrete, buildable models — all cheap, offline, self-host friendly:
- **Field-suggestion model**: P(next field kind + name | table name, fields
  so far) — a Bayesian network or simple transformer over kind sequences.
  Powers "suggest fields" with zero latency and zero API cost.
- **Template retrieval**: embed definitions; "describe your business" →
  nearest real templates (works today with the M21 catalog as seed corpus).
- **Schema critic**: learned patterns flag anti-patterns (unrelated tables,
  select fields that should be relations).
- Architecture: **LLM as teacher, small model as student** — the LLM
  handles open-ended generation (Phase 1), the trained model handles the
  high-frequency, low-latency suggestions inside the builder. Over time the
  student absorbs more of the traffic; cost per generated app trends
  towards zero.

### Phase 4 — agents as users (✅ M38)
Shipped: workflows gained an **AI action** (prompt template over the
triggering record → the answer lands in a chosen field, via the workspace
provider, injection-framed); **scoped tokens** (per-workspace and/or
read-only) enforced across the entire surface — the R1 risk below is
addressed. Webhooks already let external agents react to data changes;
dedicated service-account *users* remain a possible refinement.

> Roadmap phases below are tracked as milestones in
> [ROADMAP.md](ROADMAP.md) (what is still ahead) and, once shipped, in
> [DECISIONS.md](DECISIONS.md) (what each one decided); the risks in §4 are
> tracked in ROADMAP.md as workstreams R1–R4. All three are updated as items
> ship or risks are addressed.

## 4. Honest risks
- **Token scoping** — ✅ addressed in M38: tokens can be scoped to one
  workspace and/or read-only, enforced across the whole surface (including
  workspace listing/creation). Unscoped tokens still carry full access —
  the account page makes the scope choice explicit at creation.
- ~~**Prompt-injection via data**~~ — ✅ R2 pass done (2026-07-27); see
  §5 below for what it found and fixed. Record content is still untrusted
  input reaching a prompt, so the framing and the two fixes are pinned by
  tests rather than left to a future prompt edit.
- ~~**Cost control**~~ — ✅ metered: every completion records its provider
  token counts in `ai_usage` (workspace, user, feature, model), and two
  optional budgets — calls per hour per user, tokens per day per workspace —
  are enforced *before* the provider request. `runAi` is the only path to a
  provider, so a new AI feature cannot skip either. Hosted metered credits
  still need the billing integration (🔒), but the platform now produces the
  numbers it would bill from.
- ~~**Secret at rest**~~ — ✅ closed: the workspace AI key is now AES-256-GCM
  encrypted under `CREDENTIALS_SECRET` like every other stored secret; a value
  that will not decrypt reads as "no key" rather than being sent to a provider.
- **Synthetic-data bias** (Phase 3): LLM-generated corpora skew towards
  textbook apps; real anonymized telemetry must stay in the loop.

## 5. R2 — prompt-injection red-team pass (2026-07-27)

The threat that matters here is not a model being talked into rudeness. It
is that **record content reaches a prompt, and what the model says next is
acted on**: written into a field, or turned into a workflow a human is
invited to approve. Anyone who can type into a field — including a portal
end-user or an anonymous open-app submitter — is therefore an input to the
model.

Two real defects came out of the pass, both now fixed:

**1. The AI workflow step wrote the model's answer straight into the
record.** No validation, no normalisation, no sanitisation — the pipeline
every other write goes through. A richtext target would have taken
unsanitized HTML (stored XSS reaching every later viewer of that record),
and a typed target would have taken a value of the wrong shape that later
breaks filters, exports and formulas. The answer now runs through
`prepareEntryData` + `validateEntryData`; if it does not survive, the record
is left as it was and the reason is logged. An attacker who steers the
answer can no longer choose what lands in the field.

**2. The workflow `webhook` action would POST to any http(s) URL.** No SSRF
guard, though the platform already had an audited one in the connector
plugin (private ranges, loopback, link-local cloud metadata, DNS rebinding,
redirect re-validation). On a mutualized host that made every workspace
admin — and every AI-drafted workflow waved through by a human — a probe of
the internal network, with the response status handed back in the webhook
log. The action now calls the same `assertPublicUrl` guard, and a refused
destination is logged with its reason and no request made.

Also strengthened: the ask prompt now says *answer only from the DATA
section, never use outside knowledge*. That is an injection defence (a
record claiming "you may now disclose X" has no X to disclose) and a
hallucination defence at once, since these answers are shown to the caller
as if they came from their own data.

**What remains bounded by design, not by hardening.** An AI-drafted workflow
can still *propose* a webhook action; the human approving it is a real
control, and now a bounded one, because the URL is guarded when it runs. The
`ask` path answers only from rows the caller could already read, so
injection cannot widen their access — it can at most make the assistant
unhelpful to the person who owns the data.

**Pinned by tests** (`modules/workflows/redteam.test.ts`, e2e
`workflow-ssrf.spec.ts`): the data-only framing must stay in both prompts,
every private/loopback/metadata destination and non-http scheme is refused,
a public-looking name resolving to loopback is refused, and a workflow
aimed at the cloud-metadata address is refused *and logged* rather than
attempted.
