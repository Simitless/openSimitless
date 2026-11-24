# Commercial strategy

**Status: the pricing model is decided (§2bis). The rest is still options.**
This lays out the choices, what each one costs, and a recommendation for each.
Several numbers can only be filled in from real usage — which the meters now
record. Where that is the case it says so rather than inventing a figure.

**§2bis is the one section that is a decision rather than an argument.** It is
written down here because it was settled in a discussion outside the repo and
then could not be found again; a strategy nobody can locate is a strategy
nobody has.

The question that prompted it: *bring-your-own-key is a nice story for
self-hosters and probably fatal for traction, because "first, go and get an API
key" is what a new user meets before they have seen anything work. What can we
offer as a free trial at close to zero cost — and once somebody is at zero, is
"buy more credits" really the best we can do?*

---

## 1. The principle that decides most of the rest

**A metered resource must be an accelerant, not the product.**

When a user runs out of whatever you meter, one of two things happens:

- If the metered thing *is* the product, they stop using the product. Every
  free user who exhausts their allowance churns, and the ones who convert are
  the ones who would have paid anyway.
- If the metered thing is an *accelerant* — it makes the product faster or
  nicer, but the product works without it — they keep using it, keep building,
  and hit the upsell every time they want the accelerant back.

For this platform the product is **apps, records, portals and workflows**. The
accelerant is **AI**. So the rule is:

> Running out of AI credit must never stop a record being saved, a portal
> answering, a workflow firing, or an app being opened. Only AI stops.

This is not a nicety, it is the difference between a free tier that grows a
funnel and one that produces a churn statistic. It also means the *quota* and
the *credit* systems must stay separate: entry/app/storage quotas describe how
much product you may have (a plan), AI credit describes how much accelerant you
have left (a meter). Conflating them makes running out of AI feel like eviction.

---

## 2. Making a free trial cost almost nothing

Five levers, roughly in order of how much they buy per unit of effort.

### 2.1 Route the free tier to a small model

This is the largest single lever and it is nearly free to implement — one
config value. Between a small model and a frontier one, the same completion
differs by more than an order of magnitude in price. A free tier on a small
model can offer **ten times as many actions for the same money** as one on a
frontier model.

It also usually costs less quality than you fear for *this* workload. The AI
surfaces here are structured and constrained — "suggest fields for a table
called Invoices", "map these CSV headers", "draft a formula" — with a schema
validating the output. That is close to the best case for a small model, and
very far from open-ended reasoning.

**What to do:** measure it. R3 records `cost_microcents` per call, per feature,
per model. Run both models over the same prompts for a week and compare the
accept rate. Decide with a number, not a hunch.

**And the version of this that costs nothing per call: run the small model
yourself.** `AI_PROVIDER=openai-compatible` + `AI_BASE_URL` already points at
llama.cpp, vLLM or Ollama — no code, it is the same setting a sovereignty-minded
self-hoster uses. On hardware you already rent, the marginal cost of a free-tier
completion is approximately zero, so the free tier stops being bounded by spend
and starts being bounded by **capacity** — which is a queue, and a queue is
something a person can be told about. `AI_MAX_CONCURRENCY` is that gate
(OPERATIONS.md §Capacity).

The arithmetic that decides whether to rent a *dedicated* box for it: a small
hosted model costs roughly $0.0003 for a call of this shape (≈2k in, ≈300 out).
A GPU instance at €200/month therefore only breaks even somewhere around
**600,000 free calls a month**. So the honest sequencing is: start on a hosted
small model, keep the queue from day one, and move to your own box when volume
— not enthusiasm — says so. What makes the queue worth having immediately is
that it is also what stops a burst of free users degrading the paid ones.

### 2.2 Cache the parts of the prompt that never change

The app-generation system prompt is large and identical on every call — the
field-kind vocabulary, the view kinds, the config hints. Prompt caching charges
a fraction for repeated prefixes. For a workload where the system prompt
dominates and the user turn is one sentence, that is a large discount on the
majority of the tokens, and it costs one API parameter.

### 2.3 Make the free grant *refill* rather than run out

A one-shot signup grant is spent once and then the user is permanently at zero,
staring at a paywall on a product they have not learned yet. A monthly
allowance that resets — say a handful of AI actions a month — costs the same
per month at worst, is bounded and predictable, and **gives them a reason to
come back**. Retention is the thing a free tier is actually buying.

### 2.4 Count actions, not tokens, in the user-facing story

Internally the meter is money (R3) and it must be, because that is what the
bill is made of. But "12 AI actions left this month" is something a person can
plan around; "137,000 tokens" is not. Show actions, meter money.

The two stay reconciled by pricing an action generously: pick a per-action
allowance from the measured p95 cost of that feature, so the overwhelming
majority of actions cost less than budgeted and the meter is never the thing
that surprises somebody mid-task.

### 2.5 Keep BYO-key, and reposition it

It stops being the price of entry and becomes the escape valve: *unlimited AI,
on your own account, your own billing*. That is genuinely attractive to exactly
the people who ask for it — self-hosters, the privacy-sensitive, and anyone
whose usage is heavy enough that a plan looks expensive — and it costs nothing
to offer once the platform key is the default.

This is what PR #255 already implements: `AI_PROVIDER`/`AI_MODEL`/`AI_API_KEY`
give the deployment its own provider, and a workspace that configures its own
overrides it.

---

## 2bis. The pricing model — DECIDED

Written down here because it was decided in a discussion outside the repo and
then could not be found again. **This section is the record; §3 below is the
reasoning that led to it and is kept for the arguments, not as an open
question.**

**Charge per workspace, never per seat.** Per-seat pricing punishes exactly
what this product is best at — inviting the whole association, the whole crew,
the external portal users — and "invite everyone, pay for the workspace" is a
genuinely differentiated pitch against Airtable's per-seat tax. It also suits
the French TPE psychology it is aimed at: a fixed, predictable line, not a
headcount tax. The per-workspace quota substrate that already exists is the
billing system saying what it wants to be.

| Tier | Indicative, EUR | What it is |
| --- | --- | --- |
| **Autonome** (self-host) | free forever, AGPL | Everything. The sovereignty proof. |
| **Hosted Découverte** | €0 | 1 workspace, modest entry/storage quota, community support. The guest/try-without-an-account flow feeds it. |
| **Hosted Atelier** | ~€19 / workspace / mo | Serious quotas, unlimited members, email/SMTP, workflows. The TPE/association tier. |
| **Hosted Studio** | ~€49–79 / workspace / mo | Big quotas, portals + branding (M48–52), more custom domains, priority support. The agency/PME tier — one workspace per client is an agency's natural unit, so this tier quietly *is* the partner programme. |
| **Souverain / Enterprise** | from ~€300–500 / mo, or annual | Dedicated Postgres (BYO-database), certification/audit features, SSO when it lands, support contract, optional assisted self-host. |

**Two rules that are not negotiable:**

1. The free hosted tier must be **genuinely useful but workspace-bounded**. The
   quota system is what makes an upgrade trigger natural and fair rather than
   arbitrary.
2. **Nothing in the AGPL platform is ever removed from self-host.** The paid
   tiers sell hosting, convenience, scale and accountability — never ransomed
   features. That discipline is what makes the AGPL badge credible.

**AI:** BYO-key free at every tier; hosted credits at cost-plus-margin *later*.
"No AI bill shock — your key, your model, even local" is the counter-position
to the industry's disliked credit meters. **Do not build credit resale before
launch.**

**Win-back:** a v1 importer (the whole-app JSON import is 90% of it), a
personal letter rather than a campaign, and a lifetime *tarif fondateur* on
Atelier. Even a handful of returning users are testimonials with a ten-year
story. Size it from the legacy user count.

**The importer is built** (2026-08-09). `POST
/api/workspaces/:id/applications/import/simitless-v1` takes a v1
`*.simitless.zip` — or its `structure.json` alone — and creates a new app with
its tables, fields, records and sub-records. It really was mostly the existing
import path: `modules/legacyImport.ts` converts, and the same id remap and
insert that backup restore uses does the rest. **What it does not carry yet:
attachments** (the bytes are in the zip; uploading them into workspace storage
is a P2) **and references to v1 user accounts**, which name accounts in a
database this deployment does not have. Both are counted and named in the
response rather than dropped in silence — a partial import nobody was told
about is discovered months later, by somebody who has already thrown the old
system away.

### What the platform now provides for this, and what it does not

Everything the tiers meter is measured and enforceable:

- **entries** — `MAX_ENTRIES_PER_WORKSPACE` + per-workspace override (existing);
- **storage** — `workspace_storage`, enforced on both drivers, override via
  `settings.quotaStorageMb` (#260);
- **bandwidth** — `workspace_bandwidth`, measured, deliberately uncapped (#261);
- **AI spend** — priced in micro-cents per call, per model, per feature (#255);
- **plan** — `settings.plan`, settable by an operator, read by the AI tiering.

And what a plan can now *gate*, all through `modules/entitlements.ts`:

- **the "1 workspace" of Découverte** — `MAX_WORKSPACES_PER_USER` plus a
  plan's `maxWorkspacesPerUser`, counting workspaces a user *owns*;
- **AI spend per day** — a plan's `aiSpendPerDay`, which used to be parsed and
  ignored;
- **Studio's branding** — the `whiteLabel` plan feature. Gated only once a
  plan names it, so rule 2 above holds by construction: a self-host
  configures no plan and loses nothing. SSO is on the Enterprise line but is
  configured per deployment, so there is no per-workspace switch for a plan to
  withhold.
- **Custom domains are in every plan** (owner, 2026-11-21: "minimum blockers
  to adoption; we charge for the workspace hosting mostly"). A custom domain
  costs the deployment a row and a certificate, and it is what makes a
  published app look like the customer's own, which is when they show it to
  somebody else. What bounds it is a count, `customDomains`
  (`MAX_CUSTOM_DOMAINS_PER_WORKSPACE`, ten by default), which a plan can
  raise: an agency with a name per client is a reason to sell *more* of them,
  not the first one. The `customDomain` feature is still in the contract for
  a build that names it, and no plan here does.

The commercial build reaches all of this through one versioned contract,
`@simitless/plugin-sdk/commercial` (`CommercialServerContext`,
`COMMERCIAL_CONTRACT_VERSION`), rather than through a copy of it.

So a COGS-per-workspace figure is now computable from real data rather than
estimated, which is what the €19 and €49–79 numbers should be sanity-checked
against once a month of it exists.

**Not built, and out of scope for this repo:** subscriptions, invoices,
payment, dunning, proration. Those live in the commercial build
(ARCHITECTURE.md). The open platform's whole contribution is the meters and a
`plan` string it can compare against a list.

**One tension worth naming.** The decision says BYO-key is the launch story and
credit resale comes later; the platform-provided AI (#255) and the free-tier
model (§2.1) sit alongside that rather than against it — they exist because
BYO-key as the *price of entry* was judged likely to kill traction, since
somebody evaluating a low-code tool will not go and get an API key first. The
reconciliation: platform AI on a cheap model is the **default so the feature
works on first contact**, BYO-key is the **escape valve for anyone who wants
their own provider**, and neither is a credit meter. If that reading is wrong,
this is the paragraph to correct.

---

## 3. "Buy more credits" — and what is better than it

Credits-at-zero is not wrong, it is *incomplete*. Three problems:

1. **A hard wall at zero converts badly.** The moment somebody is most engaged
   — mid-build, mid-task — is the moment you stop them and ask for a credit
   card. Some convert. Most leave and do not come back, because the thing they
   were doing is now un-finishable.
2. **Credits are a second currency to understand.** Users have to learn what a
   credit is worth before they can decide whether to buy any. Every unit of
   explanation between "I want this" and "I paid" costs conversions.
3. **Prepaid balances are a liability**, in the accounting sense and the
   support sense: refunds, expiry policy, unused balances at cancellation.

Three better shapes, which compose:

### 3.1 Soft landing: degrade, don't stop

At zero, fall back to the small model rather than refusing. The feature stays
alive, the quality drops, and the upsell is visible *at the moment of use*
("you're on the free model — upgrade for the good one") instead of being a
locked door. This keeps the user in the product, which is the whole game.

The R3 meter makes this cheap: the budget check already runs before the
provider request and already knows the balance. The fallback is a second model
name in config and a branch.

**Built.** `AI_FREE_*` configures the cheaper provider, `AI_PAID_PLANS` says
which plans opt out of it, and a *spend* refusal on the platform's standard
provider now lands on the free model instead of throwing. Deliberately narrow:
never for the per-user rate limit (that bounds a stolen session, and serving it
more cheaply would defeat it), never for a workspace on its own key, and never
onto the model that just blew the budget. See OPERATIONS.md §Two tiers.

And the telling, which is the half that makes it an upsell rather than a
silent downgrade: every AI response carries `tier` and `degraded`, and the UI
shows a line under the answer. "Answered by the free model" is a fact about
the plan; "today's allowance is used up — this answer came from the free
model" is a change, and the moment §3.1 says the offer should be visible.
Nothing is shown on a paid tier or a workspace's own key.

### 3.2 Subscription first, credits as top-up

People understand **seats**. A plan that includes a monthly AI allowance per
seat, refilling, with overage purchasable, is the shape Notion, Airtable and
Linear all converged on for AI — not because it is fashionable but because it
solves the two problems above: one currency to reason about (the plan),
recurring revenue rather than lumpy prepayment, and no wall at zero if the
allowance refills.

Credits then exist only for the minority who genuinely exceed their plan, and
those people have already demonstrated willingness to pay.

### 3.3 Price the plan on the product, meter AI inside it

Charge for what the customer values and can predict — seats, apps, records,
storage — and treat AI as an included benefit with a fair-use ceiling. AI cost
then comes out of a margin you already have rather than being a separate
revenue line that has to justify itself. This is the lowest-friction option and
the one that scales best if AI prices keep falling (they have, consistently).

**Settled** (see §2bis): 3.3 is the model — the plan is priced on the product,
per workspace, and AI is metered inside it. 3.1 is the behaviour at the
ceiling and is now implemented. 3.2's credits are explicitly deferred until
after launch, and only if measurement shows a heavy tail worth serving.

---

## 4. What exists, and what the pro repo still owes

**Built, in the open repo:**

- A platform-provided AI key, so AI works out of the box (#255).
- Cost per call in money, not tokens, stored at the time of the call, priced
  from an operator-overridable table (#255).
- A daily per-workspace spend ceiling, plus the older per-user call limit.
- Per-workspace spend reporting for the operator (`/api/admin/ai-usage`).
- The commercial extension point (`SIMITLESS_COMMERCIAL_SERVER`) for server
  plugins, routes, and the marketplace install/commerce hooks.
- **Plan entitlements, and their enforcement** (2026-08-16). `PLAN_LIMITS`
  maps a plan to the limits it raises, and every quota the platform already
  enforced — entries, apps, storage — now resolves *override → plan →
  deployment default*. A hosted build supplies the dynamic half by registering
  an entitlements provider through the commercial hook. The reasoning for the
  split is below.

**Not built, and deliberately not in the open repo** — a self-hoster needs the
meter, not the till:

- Credit balances and a ledger.
- Checkout, invoices, tax, dunning.
- The *content* of a plan for a hosted deployment — who is on which plan, what
  was paid, when it lapses. The **enforcement** moved into the open repo
  (above) and stays there, for a reason worth stating: the routes that must
  refuse are here, and a layer that cannot see them cannot gate them. A
  commercial build that had to re-implement the entry quota to price it would
  be a second copy of the rule, which is how the two drift.


**Open questions that need real data before they can be answered:**

| Question | What answers it |
| --- | --- |
| What does one app generation actually cost? | `ai_usage.cost_microcents` grouped by feature, after a week of use |
| Is a small model good enough for the free tier? | Accept/edit/reject rate per model on the same prompts |
| How many AI actions does a converting user take before converting? | Usage per workspace, correlated with conversion, once there are conversions |
| Where is the heavy tail? | Spend distribution per workspace — decides whether credits are needed at all |
| What is the storage cost per workspace? | Not yet measured on S3 — see the gap below |

---

## 5. Storage cost: what was missing, and what is there now

Three gaps sat here — no accounting on S3, abandoned uploads leaking, and
incomplete multipart uploads billed but invisible. They were one problem in
three shapes (*objects in the bucket that nothing is accounting for*), and they
are closed. What exists now, in pricing terms:

- **Every workspace's storage is a number.** `workspace_storage` carries bytes
  and object count; uploads and deletes adjust it, and the nightly audit lists
  the store and sets it. Readable per workspace, per admin-list row, and as a
  platform total — which is the figure a storage line on an invoice has to be
  derived from.
- **The cap applies on S3.** `MAX_STORAGE_MB_PER_WORKSPACE` is enforced from
  the counter on both drivers and on both upload paths, including a re-check at
  multipart completion against the object's real size (the ticket only ever saw
  a number the client chose). Per-workspace override via
  `settings.quotaStorageMb`, which is the mechanism a paid tier would raise.
- **Abandoned uploads are reclaimed.** The audit marks unreferenced
  table-scoped objects as orphan candidates; the existing sweep re-checks them
  against a live set and deletes after the grace period. Two passes, two
  independent checks, before anything irreversible.
- **Incomplete multipart uploads are aborted** after
  `INCOMPLETE_UPLOAD_DAYS`, in addition to the bucket lifecycle rule.

- **Egress is counted too.** `workspace_bandwidth` records bytes served per
  workspace per day, from the read path rather than the write path — the other
  half of the storage bill, and usually the larger one. On S3 it is the size of
  the object whose download was authorised rather than a measurement (the bytes
  never reach us), and the `unmeasured` column says how much of any figure to
  believe. See OPERATIONS.md §Bandwidth.

Deliberately **no egress ceiling**. A storage cap refuses an upload — bounded,
reversible, and the person can delete something. An egress cap takes a
customer's public app off the air mid-month, for visitors who did nothing
wrong: §3.1's hard wall, in its most damaging form. The commercial answer to
heavy egress is a plan that includes an allowance and bills the overage, not a
switch that turns somebody's site off.

So the inputs a storage/bandwidth line would be priced from now all exist and
are measured. What does **not** exist is any billing on top of them: no plan,
no allowance, no overage, no invoice. That is §3's decision, not a gap.
