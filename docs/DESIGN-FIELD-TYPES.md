# Design for review — typing field values

**Status: shipped — P1 and P2 are both done.** The four open questions in §9
were answered on 2026-07-28 — see **§10** — and the work is **M62** in the
roadmap, sequenced after M61's data-path refactor, which is now complete.
Every claim about what TypeScript can and cannot do was checked by compiling
it, and §8 says how to reproduce each check.

**2026-08-03:** the sweep in "The wrap" below missed one call site —
`routes/open.ts`'s guest/anonymous read still returned bare values, not
`Cell`s. Fixed by routing it through `wire.ts`'s `toCells`, the same function
`toWire` uses; see `cell-wire.spec.ts` for the regression test.

**Built so far (2026-07-31):** `defineFieldType` in the plugin SDK, with the
fixed and config-derived forms of §3b, and **all 28 field plugins** migrated
onto it — 56 kinds, and §1's 41 hand-written value narrowings replaced by
declarations (§1 records what is left, and why those two are not narrowings).

Three rules came out of doing it rather than out of the design.

**A refinement belongs in the value schema unless `normalize` is what makes it
true.** Every hook parses against the value schema before it runs, so a schema
strict enough to reject `" ab1 "` gates the very normalizer whose job is to
turn it into `"AB1"` — and the write then fails for a value the plugin could
accept. `field-postal` is where that surfaced; when a check is what `normalize`
achieves, it goes in `validate`, which runs after.

**Membership of a maker-editable list is a rule, not a shape.** `select`,
`tags`, `relation` and `user` look like §3b's config-derived form —
`value: (config) => z.enum(config.options)` — and mostly are not. The value
schema is what *every* hook parses against, so deriving it from an options list
means deleting an option blanks every stored value that used it, on export, on
search, on every read, instead of merely failing the next write. So the schema
says what the kind stores (a string, a list of strings, an index) and
membership stays in `validate`. The config-derived form still earns its keep
for what it is actually for — `multinamedselect` stores a list where
`namedselect` stores one — and an id's *shape* does belong in the schema,
because no maker can edit it.

**A constraint belongs in the value schema when a value violating it should
read as absent everywhere; it stays a rule when the value still means something
to a reader.** For a scalar kind the whole value is the constraint's subject, so
the format goes in the schema — `email`, `url`, `date`, `webcontent` all do
this, and a malformed one reads as empty. The object kinds are the other way
round: `startend` and `namedlink` export the reader their client views parse
with (`asStartEnd`, `asNamedLink`), so folding "must be a datetime" or "must be
http(s)" into the schema would make a slightly-wrong span vanish from the
calendar rather than merely fail its next write. Their schemas carry the shape
and the constraints stay rules — and so do `files`, `geo` and `enrichment`,
whose readers (`asFileMeta`, `asLatLng`, `asGeoShape`) the file cells and the
map draw through. `startend` goes further and reads through a *looser*
recurrence schema than it writes: a frequency nobody recognises is no rule at
all, but an interval of 0 still describes something a calendar can draw.

**B35 found the sharpest case of this, on a scalar.** Moving `datetime` from a
naive wall clock to a UTC instant looks like a schema tightening — the format
*is* the whole value, which is exactly the shape that argues for the schema.
But the rows already in the database were in the old format, and a read path
that fails its schema returns empty rather than throwing (`toText` does, by
design, so an export still renders and the search index still builds). A
strict schema would therefore have blanked every un-migrated row: not "your
next write is refused", but "your data is gone until you migrate". So the
schema stays tolerant of both forms and `validate` — which only runs on the
write path — carries the new rule, with `normalize` converting ahead of it so
existing API clients never see the refusal at all. The general form: **when a
format changes under stored data, the schema describes what may be read and
the rule describes what may be written**, and they are only the same thing
when no old rows exist.

These object kinds are also where §7's "loose ones" turned out to be less loose
than expected. `asFileMeta` was already a *coercing* reader — it filled a
missing `size` with 0 and dropped a thumbnail without a url — and that is
`z.number().catch(0)` and `.optional().catch(undefined)` said in one place
instead of five conditionals. The declaration got shorter, not longer.

Parsing the config before every hook also turned out to fix a reachable crash:
field configs arrive as `z.record(z.string(), z.unknown())`, so `options` could
be a string, and `namedselect` called `.map` on it straight out of `validate` —
a 500 on every write to that table and on its CSV export, from one field
creation. `tests/e2e/specs/field-config-malformed.spec.ts` holds the
reproduction. The mirror case is why the check is not blanket: `valuesuggest`
shares the key but never constrains its value by it, so a malformed list
degrades to "no suggestions" rather than failing the field.

What `defineFieldType` returns is an ordinary `FieldTypePlugin`, so the
registry holds migrated and unmigrated plugins side by side exactly as §7
requires. ### §3b's third form is not being built, and that is the finding

`field-calculation` was named as the reference-derived form's customer: a value
whose shape comes from elsewhere, resolved through a `valueOfKind` that reads
the registry at parse time. With `returnType.ts` shipped the shape *is* now
knowable — `resultKindOf` reads a formula's root and answers `number`, `text`,
`boolean`, `datetime` or `tags`.

Deriving the value schema from it would still be wrong, by the second rule
above. The formula is **maker-editable**: change `sum(…)` to `concat(…)` and
every number already stored stops parsing — blanking the column on export, on
search and on every read until a recomputation catches up. Identical to
deriving a select's schema from its options list, identical answer: what is
*stored* is `unknown`, and the result kind is advisory.

So `resultKindOf` is now exported rather than parsed against, for the consumers
that want a declared type without gating a read on it — the conversion matrix,
P2's data-quality check, and a lookup or rollup wanting to know what it points
at. The third form stays unbuilt until a kind whose value is **supplied**
against another field's type asks for it. §3b said it should arrive with the
first plugin that needs it; having now looked at the only candidate, the answer
is that none does yet.

### The sweep's first step found three ACL leaks (2026-07-31)

Q2 makes this a sweep of the host's record-data paths, so the first move was to
find out how many there are. Nineteen — each one hand-assembling the same three
steps (put `type_id` back, translate storage keys to field ids, remove fields
the reader may not see), and **nine of them omitted the third**.

That is not a tidiness observation. Three were reachable disclosures, each
confirmed against a running server before it was fixed and each now carrying a
regression spec:

1. **The create and update responses echoed fields the writer cannot read.**
   A member writing a row got back an admin-only column's value — including one
   they never sent, arriving from its `defaultValue`. The list, detail and
   export paths all scrubbed; the write echo was assembled elsewhere.
2. **A public perspective link exposed admin-only columns to anonymous
   visitors** — values *and* definitions. This is the widest read surface the
   platform has: no session, no membership, anyone with the URL.
3. **A reference label on the guest surfaces leaked a hidden column.** A label
   is computed from the referenced type's display field, so an admin-only
   column one table away reached a visitor as a label. The members' path had
   always scrubbed here; `public.ts` and `open.ts` had not.

`modules/entries/wire.ts` is now the one place a stored row becomes a wire
record, and it *composes* `scrubEntryData` and `scrubI18n` rather than
re-deriving them — deliberately, because those two do not agree about unknown
keys and reimplementing either would have answered that question silently.

The internal paths keep calling `fromStorage` directly and must: `computeContext`,
`recompute`, `enrich` and the workflow engine hand values to plugin hooks and
have to see fields the *requesting user* cannot. A formula summing a salary
column still sums it for a reader who cannot see the column; scrubbing there
would make a computed value depend on who asked for it.

### The wrap (2026-07-31)

`Cell` is on the wire. A record's `data` is `{ [fieldId]: { kind, value } }`,
and a value that no longer parses against its kind arrives as
`{ kind, value: null, invalid: true, raw, error }` — Q4's "surface it", so one
bad cell degrades itself and the request still succeeds. Storage is untouched:
it stays keyed by short `storage_key` with the bare value, because
DESIGN-STORAGE.md §4 measured what repeating a key in every JSONB row costs and
repeating a `kind` in every cell would give that back and more.
`modules/entries/wire.ts` is where the two meet, and the only place a value is
wrapped — which is what the boundary commit before it was for.

**Writes take both spellings.** A client that reads a record and sends it back
sends cells; an integration, a CSV importer or a `curl` sends the bare value.
`entryDataSchema` unwraps in the one place every write path already goes
through. An *invalid* cell unwraps to its `raw`, so echoing a record back
writes the value that would not parse rather than blanking it — otherwise a
display problem would become data loss.

**§6's discriminator now works, and that is measured rather than assumed.**
`Cell` is a `oneOf` of 56 per-kind components with
`discriminator: { propertyName: "kind" }` and a full mapping. The untagged
`FieldValue` still cannot be a `oneOf` — 56 kinds, 22 distinct shapes — and
`Cell` can, because every variant pins `kind` to a different constant.
`app.openapi-components.test.ts` compiles both and shows the first failing and
the second passing on the same values. 174 named components now.

**Surfacing `invalid` in the UI is P2, not this.** The web client unwraps at
its API boundary, so every component still reads a bare value. "Data quality,
surfaced in the table" has a design of its own — an issue count beside the
table, a filter in the header, per-field-and-rule reporting — and a worse
version of it here would have been the wrong trade.

The question: legacy predates TypeScript, and this platform has it. Can a field
kind declare the type it stores, and can that be propagated so a `number` field
is known to hold a number?

---

## 1. What existed when this was written (2026-07-28)

_Kept in the present tense it was argued in; the header above says where it
stands now. The starting position was:_

- `FieldValue = unknown` and `FieldConfig` is
  `{ required?: boolean; [key: string]: unknown }`.
- Across 44 plugins there are **41 hand-written runtime narrowings**
  (`typeof value === "number"` and friends).
- **No plugin uses zod**, though zod is the validation backbone everywhere else
  and the OpenAPI document is already derived from it.

So the value axis is untyped by construction, and the config axis is worse: the
index signature means `config.mim` is a valid expression that yields `unknown`.
A typo in a config key is invisible to the compiler today.

**Where that count stands now.** Grepping the 28 field plugins' `index.ts` for
`typeof value` / `Array.isArray(value)` finds five hits: three are comments
recording what the old check *was*, and the other two are `field-select`
branching on an already-typed `string | string[]` to fold its single and
multiple kinds together — a discriminated branch, not a narrowing of `unknown`.
The rest of the platform's `typeof value` checks live in the formula engine
(`ast.ts`, `evaluator.ts`, `guard.ts`), which works on genuinely dynamic values
and is not what this section counted.

## 2. What TypeScript can actually do here

The suggestion was: make `FieldValue` a union of every kind's type, then narrow
by the field's kind. Compiled, here is exactly how far that gets.

**A union alone does not narrow.** The kind lives on the field row and the
value lives in `data[fieldId]`; they are different objects, and TypeScript has
no way to connect them:

```ts
function separate(field: FieldRow, data: Record<string, FieldValue>) {
  const value = data[field.id];
  if (field.kind === "number") {
    const n: number = value;   // error TS2322: 'string' is not assignable to 'number'
  }
}
```

That is not a limitation to work around — it is correct. The link between
`field.kind` and `data[field.id]` is a runtime string lookup, and nothing about
it is knowable at compile time.

**The discriminant has to travel with the value.** Pair them, and narrowing
works exactly as hoped:

```ts
type Cell = { [K in Kind]: { kind: K; value: ValueOf<K> } }[Kind];

switch (cell.kind) {
  case "number": return cell.value.toFixed(2);    // value is number
  case "text":   return cell.value.toUpperCase(); // value is string
  case "tags":   return cell.value.join(", ");    // value is string[]
}
```

**And when the kind is known statically, generics carry it**, which is the case
inside a plugin and in typed helpers:

```ts
function valueOf<K extends Kind>(field: { kind: K }, raw: ValueOf<K>): ValueOf<K>
```

**What is not achievable**, and should be said plainly: `entry.data["typ_124"]`
being typed `number` because `typ_124` happens to be a number field. That would
require the app's schema at compile time, and the schema is user data that
changes at runtime. See §6 — there is a place where exactly that *does* work,
just not inside the platform.

## 3. Proposal: one declaration per kind, schema and type together

```ts
const number = defineFieldType({
  kind: "number",
  value: z.number().finite(),
  config: z.object({ required: z.boolean().optional(), min: z.number().optional() }),
  validate(value, config) {
    // value is `number`; config.min is `number | undefined`
    return config.min !== undefined && value < config.min
      ? { ok: false, message: `must be at least ${config.min}` }
      : { ok: true };
  },
});
```

`defineFieldType` infers both types from the schemas, so the hooks are typed
without the author writing a single annotation:

```ts
function defineFieldType<K extends string, VS extends z.ZodTypeAny, CS extends z.ZodTypeAny>(
  spec: {
    kind: K;
    value: VS;
    config: CS;
    validate?(value: z.infer<VS>, config: z.infer<CS>): ValidationResult;
    normalize?(value: z.infer<VS>, config: z.infer<CS>): z.infer<VS>;
  },
): typeof spec;
```

### 3b. Three shapes of value type, not one

Not every kind can name its type in a `z` expression, and pretending otherwise
is how a design like this quietly acquires an `any`. There are exactly three
cases, and each gets its own declaration form:

**Fixed** — the kind always stores the same shape. `number` → `z.number()`,
`text` → `z.string()`, `tags` → `z.array(z.string())`. Most of what the 28
field plugins register. `value` is a schema.

**Config-derived** — the shape depends on this field's *own* config. A select
with `multiple: true` stores `string[]` and otherwise `string`; a relation with
`many` stores a list of entry ids. `value` becomes a function of the parsed
config, which keeps both the runtime schema and the static type exact:

```ts
value: (config) => (config.multiple ? z.array(optionId) : optionId),
```

**Reference-derived** — the shape depends on *another field*, possibly of
another kind, possibly on another type. This is the case that needs a declared
mechanism rather than a schema: a lookup or rollup stores whatever the field it
points at stores, and a calculation stores whatever its formula returns.

The mechanism is to **pin the resolved kind into the config** at configure
time, and declare the value as a reference to it:

```ts
const lookup = defineFieldType({
  kind: "lookup",
  config: z.object({ sourceFieldId: fieldId, resultKind: kindRef }),
  value: valueOfKind((config) => config.resultKind),
});
```

`valueOfKind` returns a `z.lazy` that reads the registry when it parses, so at
runtime the value is checked *exactly* — against `number` if that is what the
source field is. Statically it is the union `ValueOf<Kind>`, because which
member it is genuinely isn't knowable at compile time. That split is the honest
answer: **precise at runtime, union at compile time**, and no `unknown`
anywhere.

Pinning matters for more than typing. A dependency nobody recorded is a
dependency the conversion matrix can't follow and the data-quality check
(§10, Q4) can't evaluate — if the value's validity depends on a field whose
kind changed, something has to know. Pinning also makes the failure visible:
converting the source field leaves `resultKind` stale, which is a detectable
inconsistency rather than silently wrong data.

This left one gap when the design was written: **`field-calculation` could not
fill `resultKind` automatically**, because the function catalogue was
deliberately data-only and carried no return types, and the coercion helpers in
`values.ts` are `Value = unknown` by design (formulas coerce rather than
type-error, so non-programmers get `sum("3", 4) === 7`). The choice was
therefore between teaching the catalogue return types and making the maker
declare the kind by hand.

**Decided and done: the catalogue declares them.** `signatures.ts` gives all
286 callable names a machine-readable shape — argument types, arity and a
return type — and `returnTypeOf()` reads a formula's type from the function at
its root, asking both branches of an `if` and answering `"any"` when they
disagree. So a calculation field's `resultKind` is derived, not typed in.

Two things came with it that were not the point but are worth recording. The
same declarations let the evaluator check arguments and results, which turned
`round("abc") === 0` and `sqrt(-1) === null` — wrong answers indistinguishable
from right ones — into errors that name the function. And the check is applied
to plugin-contributed functions too, so the SDK gained an optional `signature`
field: an addon that declares one is treated exactly like a built-in.

**The crucial part is that the schema is a runtime object, not just a type.** A
plugin that merely *declared* `validate(value: number)` would be lying: the
platform would have to cast, and the cast breaks exactly where the safety
matters — a CSV import, a record written before a field was converted, a
payload from an inbound webhook. Parsing at the boundary means the type is
**earned**:

```ts
function toCell(kind: Kind, raw: unknown): Cell | null {
  const parsed = REGISTRY[kind].value.safeParse(raw);
  return parsed.success ? { kind, value: parsed.data } as Cell : null;
}
```

This is the same failure this codebase already hit once from the other
direction: filters compiled `(data->>'x')::numeric` on the assumption that a
numeric-looking filter meant numeric data, and an empty string in one row
turned an ordinary request into a 500.

## 4. What it catches that nothing catches today

Compiled against the prototype — these are real compiler errors, not
aspirations:

```
error TS2339: Property 'mim' does not exist on type
              '{ required?: boolean; min?: number }'
error TS2339: Property 'toUpperCase' does not exist on type 'number'
```

The first is the interesting one. Today `config.mim` is a legal expression
returning `unknown`, so a mistyped config key fails silently at runtime, in one
field kind, for whoever configured that option.

Honest limit found while testing: a `normalize` for a text field returning
`value + 1` is **not** an error, because `string + number` is a string in
TypeScript. Typing narrows the space of mistakes; it does not close it.

## 5. Where this reaches, and where it stops

| code | today | after |
|---|---|---|
| inside a plugin | `unknown` + hand narrowing | fully typed from the schema |
| plugin config | `unknown`, typos invisible | typed, typos caught |
| conversion matrix (M59) | `unknown → unknown` | `convert<From, To>` checkable |
| formula engine | inferred at evaluation | a `number` field is known to yield a number |
| OpenAPI document | field values untyped | per-kind components + discriminated `Cell` (§6) |
| generic platform paths | `unknown` | **still effectively unknown** |

That last row is the honest ceiling. `validate`, `prepare`, `filters`,
`export`, the ACL scrub — these iterate heterogeneous fields, so the best they
can hold is `Cell`, and every use still has to handle every kind. The win is
concentrated in plugin authorship and in the typed islands, not spread evenly.

Which means: **do not turn `FieldValue` into a bare union and stop there.** A
union of ~15 concrete types makes generic code harder than `unknown` does —
`String(value)` stops compiling in a dozen places — while giving those places
nothing, since they cannot narrow. The union is only useful as the range of
`ValueOf<K>`, reached through a `Cell`.

## 6. What the OpenAPI document should carry

There is a construction where `entry.data.typ_124` is literally typed `number`:
a client generated per app, because the schema is fixed at generation time.
**Decided against** (§10, Q3) — Simitless does not generate a per-app client,
and that limitation is accepted rather than designed around.

What is *not* accepted is the document staying vague where it needn't be. The
platform already publishes `GET /api/openapi.json` from the same zod schemas,
and today a field value is an untyped blob in it. Once each kind carries a value
schema, the generic document can say considerably more without knowing any
app's schema:

- a **named component per kind** (`TextValue`, `NumberValue`, `TagsValue`),
  emitted straight from the kind's zod schema — the same derivation the rest of
  the document already uses;
- a **discriminated `Cell`** — `oneOf` the per-kind components with
  `discriminator: { propertyName: "kind" }` — which is exactly the `Cell` of §2
  and generates as a proper tagged union in every language, so a consumer's
  `switch` on `kind` narrows for them the way it narrows for us;
- **config shapes per kind** on the type/field endpoints, where today the
  index signature means the document promises nothing at all.

### What shipped, and the one thing that could not (2026-07-31)

The components are in the document: **56 value components and 56 config
components**, one pair per registered kind, emitted from the schemas the
migration put there, plus `FieldValue`, `FieldConfig` and `EntryData` — 117
named schemas where there was one. `EntryData` is referenced from the entry
endpoints and `FieldConfig` from the type endpoints, so the two places this
section calls out as promising nothing now name every shape they accept. Route
schemas tagged `.meta({ id })` are hoisted into `components.schemas` and their
`$ref`s repointed, so a shape used by five routes is described once.

**The discriminator could not ship, and not for the reason expected.** The plan
was `oneOf` + `discriminator: { propertyName: "kind" }`, waiting only on the
§10 Q2 sweep to put a `kind` on the wire. What compiling it showed is that the
undiscriminated fallback cannot be `oneOf` at all: `oneOf` demands *exactly
one* member match, and 56 kinds share only **22 distinct value shapes** —
sixteen store a plain string, four an integer, three a list of strings — while
`button` and `calculation` accept anything. Every value of every kind matches
at least two members, so a `oneOf` union rejects the entire API. Measured with
ajv, not reasoned about: `app.openapi-components.test.ts` keeps both the
passing `anyOf` and the failing `oneOf` as tests.

So `FieldValue` is `anyOf` — true, and honest that it enumerates rather than
discriminates. That ambiguity is the sharpest argument for the sweep in this
document: a tag on the wire is precisely what turns 56 named shapes from a
catalogue into something a generator can `switch` on.

So the rule is: **type everything the platform knows, describe honestly what it
cannot.** A record's `data` map stays keyed by field id with `Cell` values —
which is the truth *on the wire*, and the only truth a consumer sees; storage
keys those same values by the field's short `storage_key` and
`storageEncoding.ts` translates at the edge (DESIGN-STORAGE.md §4) — rather
than being flattened into an object whose keys we would have to invent. A consumer who wants concrete per-field types can
generate them from their own app's schema through the types endpoint; the
platform does not do it for them.

## 7. Cost, risk and sequencing

- **28 field plugins** to migrate. Mechanical for the fixed kinds, real design
  work for the loose ones — and per §10 Q1 they do **not** get to stay loose. A
  file reference, a geo shape, an enrichment result: each has a shape somebody
  knows and nobody has written down. Writing them down is where the effort and
  most of the value sits.
- **A breaking SDK change.** M44's direction is third-party plugins, so this is
  much cheaper before any exist — the same argument as doing the storage rework
  while there are no users.
- **Sequence it after the storage refactor** in DESIGN-STORAGE.md §9b. That one
  already rewrites every record-data path; two large sweeps of the same code in
  flight at once is how conflicts and silent mistakes happen.
- **Migrate one plugin per commit**, not all 28 in one — the registry can hold
  old-style and new-style plugins side by side during the transition.
- **The data-quality half (§10 Q4) is a user-facing feature**, not a footnote:
  migrate what can be migrated, mark the rest, and surface it in the table
  rather than in a log. Roadmap M62 P2 carries the shape.

## 8. Reproducing the checks

- Union does not narrow across objects: a `FieldRow` with `kind`, a
  `Record<string, FieldValue>`, and an `if (field.kind === "number")` — expect
  `TS2322`.
- Discriminated `Cell` does narrow: the mapped type in §2, `switch (cell.kind)`,
  calling a kind-specific method in each arm — expect a clean compile.
- Inference through `defineFieldType`: declare the generics as
  `VS extends z.ZodTypeAny` and use `z.infer<VS>` in the hooks. Declaring
  `V` directly and writing `value: z.ZodType<V>` does **not** infer — it was the
  first thing I tried, and every hook parameter came back `unknown`. *(As
  built, the constraint is spelled `z.ZodType`: this repo is on zod 4, where
  `ZodTypeAny` still resolves but is deprecated in favour of it. The advice is
  unchanged — what matters is constraining the schema generic and inferring
  through it.)*
- What it catches: mistype a config key and call a string method on a number
  field's value; expect `TS2339` on both.

## 9. Open questions — all four answered in §10

Kept as asked, so the decisions below read against the question they answer.

1. **Do loose kinds get a loose schema, or an escape hatch?** A JSON field is
   honestly `z.unknown()`. That is fine, but it should be a deliberate mark in
   the plugin rather than something that quietly spreads.
2. **Does `Cell` replace the raw value in the host, or sit beside it?**
   Replacing is cleaner and is a large sweep; sitting beside it means two
   representations, which is how drift starts.
3. **Is the per-app generated client (§6) in scope for this milestone**, or a
   follow-on once field values appear in the OpenAPI document?
4. **What happens to a stored value that no longer parses** after a maker edits
   a field's config — reject the read, or surface it as an invalid cell? The
   filter crash suggests surfacing beats throwing.

## 10. Decisions

Settled in review (2026-07-28):

| # | question | decision |
|---|---|---|
| 1 | loose schema, or escape hatch? | **Neither — a plugin declares what it expects.** A JSON field holding known fields declares those fields. No blanket `z.unknown()` as a shrug. For a value whose shape comes from *another* plugin, there is a declared mechanism (§3b) rather than a loophole. |
| 2 | does `Cell` replace the raw value, or sit beside it? | **Replaces it.** Two representations is how drift starts, and pre-launch is when the expensive choice is still cheap. |
| 3 | per-app generated client in scope? | **No.** Simitless does not generate a per-app client; that limitation is accepted. But **the OpenAPI document types everything it can** (§6). |
| 4 | what happens to a value that no longer parses? | **Migrate where possible, surface where not.** The M59 conversion matrix already runs on a kind change; this extends it to config changes. What cannot be converted is not thrown away and not thrown *at* the reader — it is marked and reported (M62). |

### Consequences worth stating

**Q1 has a cost, and it is the right one.** "The plugin declares what it
expects" means the loosest kinds are where the design work actually is —
`field-files`, `field-geo`, `field-enrichment` and the calculation family hold
the shapes nobody has ever written down. Writing them down is most of the value
of this milestone and most of its effort; the fixed kinds (`text`, `number`,
`boolean`) are an afternoon.

**Q2 makes this a sweep, not an addition.** Replacing the raw value means the
host's record-data paths change shape, which is the *same* set of call sites
§9b of DESIGN-STORAGE.md is about to rewrite. That reinforces §7's sequencing
rather than competing with it: storage first, then this, and the second sweep
gets to lean on a data path that has already been made explicit once.

**Q4 changes reads, not just writes.** "Surface it" means a read of an invalid
value must return something the UI can render — so `Cell` needs an invalid
member (`{ kind, value: null, raw, error }`) rather than a parse failure
propagating. This is the same lesson as the numeric-cast 500 in #137: a bad
value in one row must degrade that cell, never the request. The parse boundary
in §3 therefore never throws on read; it throws on write, where the caller can
still do something about it.
