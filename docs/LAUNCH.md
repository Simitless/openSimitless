# Launch — the next month

**Written 2026-08-23, for the four weeks from 2026-08-24.** A plan, so it
should be edited as it meets reality; when the month is over it becomes a
record and moves to [DECISIONS.md](DECISIONS.md) with what actually happened.

This is downstream of [POSITION.md](POSITION.md), whose conclusion decides the
shape of it:

> The feature risk is largely retired. The usage risk is entirely intact.
> Nobody has used this in anger.

Everything below follows from that. The platform does not need more capability
next month. It needs **ten strangers, watched closely**, and the instrumentation
to know what they did.

---

## 1. What kind of launch this is

**A soft launch to a small, hand-picked group. Not a splash.**

The argument against a Product Hunt-style launch right now is not modesty, it
is arithmetic. A splash spends the one first impression against a funnel nobody
has measured, on a product whose own review says several features were
reachable only in theory until an end-to-end test went looking. If the sign-up
→ first app → invite path loses people at step two, a hundred visitors buy the
same lesson as ten and burn the launch.

So: ten users, by hand, one at a time, with somebody watching each of them.
Widen only when the funnel says the path holds.

---

## 2. Before the first stranger arrives

A checklist, because every item on it is invisible when it is wrong.

| Must be true | Why | Where |
| --- | --- | --- |
| `SMTP_URL` and `EMAIL_FROM` set, and a test mail received | Without them invitations, resets and the new-device warning silently do not send. Everything else looks fine | [SELF-HOSTING.md §1](SELF-HOSTING.md) |
| `ADMIN_EMAILS` set, `/admin` opens | It is where the funnel is read, and where security notices go | [OPERATIONS.md §Admin](OPERATIONS.md) |
| `MAX_ENTRIES_PER_WORKSPACE` and `MAX_STORAGE_MB_PER_WORKSPACE` non-zero | Unset means unbounded, and sign-up is about to be open to people we do not know | [OPERATIONS.md](OPERATIONS.md) |
| A restore rehearsed, not just a backup taken | A backup nobody has restored is a hypothesis, and the first month is when losing somebody's data would matter most | [SELF-HOSTING.md §3](SELF-HOSTING.md) |
| `PLATFORM_TERMS_URL` points at real terms, and a privacy statement exists | B33 built the consent flow; it links to whatever is configured, including the placeholder | [OPERATIONS.md](OPERATIONS.md) |
| Rate limits reviewed rather than assumed | On by default (50 sign-ups/hour/IP, 30 workspaces/hour/IP, 120 public/minute/IP). Confirm they suit a launch rather than a test box | [OPERATIONS.md §Abuse protection](OPERATIONS.md) |
| A decision, written down, on whether sign-up is open to anyone | Open is defensible — the template demos mint accounts already — but it should be a choice, not a default nobody made | — |

**None of this is code.** If any of it is not true, the fix is an afternoon and
it belongs before week 1, not in it.

**The checklist is now answered by the server** (2026-08-30). `/admin` opens on
a readiness section, and the boot log warns about anything on this table that
would fail silently. Two rows are deliberately never green: *a restore
rehearsed* and *rate limits reviewed* are judgements the server cannot make,
and reporting them as ready because a related setting exists would launder a
question nobody answered into a reassurance. They report the fact and leave the
question open.

---

## 3. Week 1 — instrument the funnel ✅ built (2026-08-30)

_Both halves shipped: `/admin/activation` and the security page. What the
building changed about the plan is at the end of this section._

The platform can say how many users, workspaces, apps and records exist, daily,
in `/admin/stats` and its history. That is a **level**, and a level cannot
answer the only question that matters next month:

> Of the people who signed up, how many built something, and how many came
> back?

So week 1 builds the **activation timeline**: per account, the first time each
of five things happened.

| Step | What it means |
| --- | --- |
| 1. Signed up | The account exists |
| 2. First app | They got past the empty state — from a template or from scratch, recorded separately, because which one wins is a product decision |
| 3. First record | The app holds something real, which is the moment it stops being a demo |
| 4. Invited somebody | The first sign that it is a tool rather than an experiment |
| 5. Came back on another day | Retention's smallest honest form |

Two rules for this work, both learned the hard way in this repo:

- **It is read from what already exists wherever possible.** Accounts, apps and
  records all carry `created_at`; a timeline over them is a query, not a new
  event stream. Only "came back" needs something new, and session rows already
  carry it.
- **It ships with an e2e that walks a browser through all five steps and
  asserts the timeline records them.** A funnel that quietly records nothing
  looks exactly like a funnel with no users, and we would not find out until we
  tried to read it in week 4.

**What building it changed.** Two things the plan assumed turned out
differently, and both are worth carrying forward:

- **The five steps are not a staircase.** Somebody can invite a colleague
  before they add a record, so the funnel counts each step independently rather
  than forcing an order. A funnel that assumed a sequence would under-report
  the last step for exactly the most engaged accounts.
- **"Came back" needed the clock staged, not the behaviour.** A suite that runs
  in twelve minutes cannot wait a day, so the e2e backdates the account *and*
  its first session, then signs in for real. The first attempt moved only the
  session — which left sign-up still on today, and the step correctly reported
  nothing. The failure was right, which is the small proof that the step means
  what it says.

Also in week 1, and cheap: **the security page**. POSITION.md §3.5 calls it the
cheapest differentiation available — passkeys, TOTP, SSO/SAML/SCIM, step-up
verification, device recognition, all in the open build with no upsell. It
currently cannot be discovered by anyone outside this repository.

Shipped at `/security`, linked from the landing footer, in the sitemap, and
rendered for link-preview bots. It carries a **"what we do not claim"**
section — no SOC 2, self-hosting responsibilities, SSO per deployment rather
than per workspace — because a security page that lists only strengths teaches
a careful reader to discount all of it.

---

## 4. Week 2 — the ten

**Where they come from is the open question of this plan, and it needs an
answer before week 2 rather than during it.**

The obvious first population is the one that already knows the name: people who
used Simitless v1. The v1 importer (B36) exists precisely as the win-back
mechanic — a `*.simitless.zip` becomes a working app here, with an honest report
of what did not come across. Whether that audience is reachable — a mailing
list, an export of old accounts, anything — is a question for the person who
ran v1, not something this document can assume. **If it is reachable, it is
the strongest channel available and the importer is the reason.**

Failing that, in order of warmth:

1. **People with the problem, approached individually.** Ten conversations, not
   a campaign. Someone running a small operation on spreadsheets who has
   already complained about it.
2. **The template catalogue as the front door.** 68 models, public, each
   launching into a working app in one click. It is the only marketing surface
   that already demonstrates the product instead of describing it.
3. **The self-host audience**, who are the easiest to reach (the
   security-and-sovereignty story is unusual and checkable) and the slowest to
   convert into revenue. Worth doing, worth not counting as the ten.

**What "watched closely" means:** for each of the ten, know what they were
trying to build, whether they got there, and where they stopped. That is a
conversation, not a dashboard. The dashboard is for week 4.

---

## 5. Week 3 — fix what the ten hit, build nothing else

The rule for this week is the whole of it: **no new features.** Every hour goes
to what the ten people actually ran into.

The expectation, stated in advance so it can be checked afterwards: most of
what they hit will not be missing capability. It will be the empty state, the
wording of an error, a step that needed explaining, and at least one feature
that turned out not to work when a real person used it — because that has been
the finding of every piece of work in the last three months.

---

## 6. Week 4 — read it, and decide

The funnel from week 1 now has real numbers in it. Five questions
[COMMERCIAL.md](COMMERCIAL.md) says can only be answered from usage become
answerable:

- What does one app generation actually cost? (`ai_usage.cost_microcents` by
  feature)
- Is a small model good enough for the free tier?
- How many AI actions does a converting user take?
- Where is the heavy tail of spend?
- What does storage cost per workspace?

And the funnel answers its own: which step loses people.

**Then one decision: widen, or fix and repeat.** Widening means a public
launch, pricing turned on, and the billing loop the pro repo still owes.
Repeating means another ten. Repeating is not failure — it is the cheap version
of finding out.

---

## 7. What is deliberately not in this month

Each of these is real work that would be the wrong work now.

- **Pricing and billing.** The meters, the spend ceilings, the plan enforcement
  and the storage/bandwidth counters all exist; the till is in the pro repo and
  unbuilt. Building it before the funnel has numbers means pricing a product
  against a guess.
- **Per-workspace SSO.** The blocker for an enterprise SaaS customer, and there
  will not be one this month.
- **The marketplace.** An ecosystem with no members is a feature, not an
  ecosystem, and nothing about ten users changes that.
- **M37, the learning app-builder.** Its own design says the decision cannot be
  made before the corpus exists — and the corpus is what this month starts
  producing.
- **A native mobile app.** Right market, wrong month.

---

## 8. What would say "stop and rethink"

Written down now, while it is cheap to be honest:

- **Fewer than half the ten reach a first record.** The product is not the
  problem; the path into it is, and no amount of capability fixes that.
- **Nobody comes back on a second day.** The thing being built is a demo, not a
  tool, and the next month is about why.
- **Something in the security posture fails in front of a real user.** That is
  the claim the differentiation rests on; it has to be true before it is
  marketed.
- **The same feature turns out not to work for two different people.** That is
  the standing risk in POSITION.md going from a caveat to a verdict, and it
  would mean the testing pass has to widen before the funnel does.
