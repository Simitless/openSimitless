# Formula functions

The `calculation` field type evaluates a formula per record through a safe Pratt
parser (no `eval`). This documents the library, the rules an author and an addon
must respect, and what is deliberately still missing.

Source: `plugins/field-calculation/src/evaluator.ts` (core set, evaluation) and
`plugins/field-calculation/src/functions/*` (the grouped modules).

**286 functions**, plus 7 special forms — up from 137. The gap analysis that
produced this list is in §7.

## 1. The library

| Category | Functions |
| --- | --- |
| **Math** (24) | `abs` `ceil` `ceilto` `floor` `floorto` `round` `trunc` `sign` `mod` `clamp` `sqrt` `cbrt` `square` `cube` `pow` `exp` `hypot` `log` `log2` `log10` `sum` `avg` `min` `max` |
| **Number** (12) | `int` `roundup` `rounddown` `mround` `quotient` `gcd` `lcm` `factorial` `combin` `permut` `sumsq` `tonumber` |
| **Trigonometry** (14) | `sin` `cos` `tan` `asin` `acos` `atan` `atan2` `sinh` `cosh` `tanh` `degrees` `radians` `pi` `e` |
| **Statistics** (14) | `median` `mode` `stdev` `stdevp` `variance` `variancep` `percentile` `quartile` `product` `counta` `countblank` `countunique` `geomean` `harmean` |
| **Money** (6) | `percent` `formatmoney` `roundmoney` `vat` `withvat` `withoutvat` |
| **Finance** (12) | `pmt` `fv` `pv` `rate` `nper` `ipmt` `ppmt` `npv` `irr` `xnpv` `sln` `syd` `ddb` |
| **Text — case** (11) | `upper` `lower` `capitalize` `decapitalize` `swapcase` `titleize` `proper` `camelize` `classify` `dasherize` `underscored` |
| **Text — substring** (9) | `substring` `left` `right` `mid` `find` `search` `substitute` `replace` `exact` |
| **Text — regex** (4) | `regexmatch` `regexextract` `regexreplace` `regexsplit` |
| **Text — shape** (19) | `trim` `ltrim` `rtrim` `clean` `pad` `lpad` `rpad` `truncate` `chop` `repeat` `rept` `surround` `quote` `unquote` `splicetext` `insertinstring` `reversetext` `concat` `concatenate` |
| **Text — inspect** (13) | `length` `len` `contains` `startswith` `endswith` `indexin` `countchar` `chars` `words` `splitlines` `initials` `levenshtein` `code` |
| **Text — transform** (7) | `replaceall` `slugify` `humanize` `striptags` `escapehtml` `unescapehtml` `char` |
| **Date — parts** (12) | `now` `today` `year` `quarter` `month` `day` `hour` `minute` `second` `weekday` `weeknumber` `isoweeknumber` |
| **Date — construct** (4) | `date` `datetime` `time` `datevalue` |
| **Date — boundaries** (12) | `startofday` `endofday` `startofweek` `endofweek` `startofmonth` `endofmonth` `startofquarter` `endofquarter` `startofyear` `endofyear` `edate` `eomonth` |
| **Date — business** (3) | `workdays` `workday` `isworkday` |
| **Date — other** (12) | `dateadd` `datediff` `formatdate` `timestamp` `fromtimestamp` `age` `dayname` `monthname` `dayofyear` `daysinmonth` `isweekend` `isleapyear` `isdate` `isfuture` `ispast` |
| **Logic** (16) | `if` `switch` `and` `or` `not` `xor` `coalesce` `isblank` `isempty` `isnumber` `istext` `isbool` `isarray` `iseven` `isodd` `count` |
| **Array** (20) | `first` `last` `nth` `unique` `compact` `flatten` `sortasc` `sortdesc` `reversearray` `slicearray` `join` `textjoin` `union` `intersection` `without` `includes` `keys` `haskey` `getfield` `predecessor` `successor` |
| **Rollups** (21) | `pluck` `sumif` `countif` `averageif` `maxif` `minif` `filterby` `sortby` `maxby` `minby` `groupcount` `any` `every` `none` `sequence` `rangearray` `take` `drop` `sumproduct` `lookup` `cumulative` `rank` |
| **Encoding** (11) | `encodeurl` `decodeurl` `base64encode` `base64decode` `md5` `sha1` `sha256` `jsonparse` `jsonstringify` `isjson` `tobase` `frombase` |
| **Bits** (5) | `bitand` `bitor` `bitxor` `bitshiftleft` `bitshiftright` |
| **Validators** (3) | `isemail` `isurl` `isphone` |
| **Geo** (6) | `distance` `latof` `lngof` `bearing` `midpoint` `withinradius` |
| **Language** (2) | `sentiment` `sentimentlabel` |

### Special forms (not in the `FUNCTIONS` map)

These are evaluated **lazily** by the evaluator itself, which is why they cannot
be ordinary registry entries — arguments are otherwise evaluated eagerly, before
the function is entered.

| Form | Purpose |
| --- | --- |
| `parent("fieldId")` | A field of the parent record. |
| `ref("relFieldId","fieldId")` | A field of the single referenced record. |
| `refs("relFieldId","fieldId")` | Those fields across all referenced records, as a **list of values**. |
| `backlinks("relFieldId","fieldId")` | Same, for records pointing *at* this one. |
| `iferror(value, fallback)` | Contains an error instead of propagating `#ERR:`. |
| `iserror(value)` | Boolean form. |
| `ifs(cond, val, …, default?)` | Multi-branch; only the winning branch is evaluated. |

`functionNames()` returns the map **and** these forms — anything driving a
picker or an AI prompt should use it rather than `Object.keys(FUNCTIONS)`, or it
will advertise the library as lacking exactly the features that make it useful
here.

### Operators

`+ - * / % ^`, comparisons (`= != > >= < <=`), and `&` for string concatenation.
`^` is right-associative and binds tighter than `*`; unary minus binds tighter
still, so `-2 ^ 2` is `4` — Excel's answer, not most languages'.

## 2. Index conventions

Two are in play, on purpose:

- Platform-named functions (`substring`, `nth`, `slicearray`, `insertinstring`)
  are **0-based**.
- Excel-named functions (`mid`, `find`, `search`, `replace`) are **1-based**,
  and `find`/`search` return `0` for "not found".

Someone typing `MID` carries Excel muscle memory; silently shifting their result
by one is worse than having two conventions under two names.

## 3. Error handling

`evaluateFormula` wraps evaluation in a `try`/`catch` and returns `#ERR: …` as
the cell value, so a broken formula degrades **one column** — it does not break
writes to the table.

`iferror` / `iserror` give the author control over that outcome. They also treat
an *inherited* `#ERR:` string as an error, so a failure in one column cannot
spread down a chain of formulas and into exports.

## 4. Determinism (read before adding functions)

Computed values are **stored** and recomputed on dependency changes, and the M41
certification digest hashes the configuration. Functions must be **pure and
deterministic**, or recomputation silently changes stored data and audit trails
stop reproducing.

- `now()` / `today()` / `age()` / `isfuture()` / `ispast()` (without an explicit
  reference date) break this mildly — a stored value drifts from what a fresh
  evaluation returns. They predate the rule and are the documented exceptions.
- **Do not add `rand()`, `randbetween()`, `uuid()`.** If randomness is wanted it
  belongs in a *generate-on-create* default (the `generateDefault` hook), not in
  a recomputed formula.

### Dates do not depend on the server

`date()` parses a bare `"2026-07-07"` as UTC midnight, so a local-time getter
returns **6 July** on any host west of Greenwich. The whole date group therefore
reads and writes UTC; `dates.test.ts` pins this by running the assertions under
`TZ=America/Los_Angeles`. Without it, a computed column would hold different
values on a UTC host and on a self-hoster's — the same class of bug as a
non-deterministic function.

**A date or time written without a zone is read as UTC too** (#396). That
one test did not catch the parser: `new Date()` reads `2026-08-04T10:00`,
the form the library's own date & times are written in, and `Aug 4, 2026`
in the host's zone, so `hour(datetime(2026, 8, 4, 10, 0))` was 17 on a
server in Vancouver and `formatdate("2026-08-04")` said Aug 3. `date()` now
reads both as UTC, and keeps a value that names its own zone (`Z`, `+02:00`,
`GMT`) as written. The package's `test` script runs the whole suite three
times, the third time under `TZ=Asia/Kolkata`, so a getter or a parse that
reads the host's zone fails in the gate rather than on somebody's server.

### Dates are the workspace's (#397)

The server's zone never matters (above); the **workspace's** does. A formula
is evaluated in the workspace's zone, else UTC, and never in the zone of
whoever saved the record: the answer is stored, so it must not change with
who saved last. In that zone:

- **A stored date & time is read as the workspace's wall clock.** In a
  Vancouver workspace, a meeting stored as `2026-08-05T02:30:00.000Z` is
  `day()` 4 and `hour()` 19, which is what its cell shows. `startofday`,
  `dayname`, `isweekend`, `formatdate` and the rest follow.
- **`today()` is the workspace's date and `now()` its wall clock**, written
  `YYYY-MM-DDTHH:MM` with no offset, like every date & time the library
  returns. Such a value, fed back into a formula, is read as a wall clock in
  the same zone, so a chain such as `day(dateadd({When}, 1, "day"))` stays
  on the workspace's calendar.
- **Elapsed time is between moments.** `timestamp`, `datediff`, `isfuture`
  and `ispast` read a wall clock as the moment it is in the workspace's zone,
  so `timestamp(startofday({When}))` is that zone's midnight, and two hours
  across a change of clocks are counted as they passed.
- **A date is a date.** `day("2026-08-04")` is 4 in every zone.

A workspace with no zone, or one set to UTC, computes exactly what it did
before.

**A pinned field is read in its pin** (#472). A date & time field pinned to
`Europe/Paris` means Paris for everybody, so `day()` and `hour()` of it give
the Paris day and hour, as its cell does, in any workspace. Elapsed time is
unchanged: `timestamp()` of it is the same moment. A value worked out from it
(`dateadd`, `startofday`) keeps the Paris wall-clock numbers but no longer
knows it was Paris, so a `timestamp()` of *that* is read in the workspace's
zone.

`dateadd` and `datediff` take their unit in any case, singular or plural:
`"hours"` used to fall back to a day.

## 5. Regex safety

A formula is authored by a schema editor but evaluated on **every write**,
including the unauthenticated guest-submit path. `new RegExp(p).test(v)` runs
synchronously on the event loop, so a catastrophic-backtracking pattern would be
a remote freeze of the server.

All four `regex*` functions go through `compileSafeRegex` in
`@simitless/plugin-sdk` — the same guard the `pattern` field constraint uses.
It lives in the SDK precisely so there is **one** copy of that control; a second,
drifting copy in the calculation plugin would be worse than none, because it
would look guarded. A refused pattern yields the "no match" answer (`false`,
`null`, the input unchanged) — never a match-everything.

## 6. Extending the library from a plugin

Field types, exporters and connectors all come through the plugin SDK; formula
functions now do too, via `PluginManifest.functions`:

```ts
import { definePlugin } from "@simitless/plugin-sdk";

export default definePlugin({
  name: "@acme/formulas-accounting",
  version: "1.0.0",
  functions: [
    {
      name: "amortise",
      arity: [3, 4],
      fn: (cost, life, period, factor) => /* … */ null,
      help: { signature: "amortise(cost, life, period, [factor])", description: "…" },
    },
  ],
});
```

The host wires this in `apps/server/src/plugins.ts`:
`registerFormulaFunctions(registry.listFunctions())`, after every manifest is
loaded. Registration **throws** on a collision — with an existing function, with
a reserved special form, or between two plugins. Silently shadowing `sum()`
would change every stored value in an app the addon's author has never seen, so
a name clash fails boot loudly instead.

`fn` must obey §4. Arity is enforced by the host wrapper, so a plugin does not
have to check argument counts itself.

## 7. What is still missing

Deliberate omissions, and the reasoning:

- **Array-of-record rollups.** `backlinks()` returns a list of *values*, not
  records, so `pluck`/`sortby`/`maxby`/`minby` accept object lists but have no
  in-language way to produce one yet. A `records("relFieldId")` accessor is the
  natural next step; the rollup functions are already written to handle it.
- **Lambda / `map` / `reduce`.** Would need first-class functions in the
  language. Worth doing, but it is a parser change, not a library one.
- **Cross-table lookups** beyond declared relations (Excel's `VLOOKUP` over an
  arbitrary range). `lookup()` covers the parallel-rollup case; anything wider
  should be a relation, not a formula.
- **`cumipmt` / `cumprinc` / `db` / `amordegrc`.** Reachable by summing `ipmt` /
  `ppmt`; the French-fiscal ones need care to be worth shipping.
- **Localised number/date parsing** (`datevalue` on `"07/07/2026"` is
  ambiguous by locale). Needs a locale argument and a decision on defaults.
- **Unit conversion** (`convert("5","km","mi")`). A big table, better as an
  addon package now that §6 exists — it is the obvious first customer.

## 8. Parity with the legacy platform

Source: `legacy/simitless-pro/src/imports/data/calculation/`.

> **Status:** §8.1's graphical builder, the per-node trace, §8.2's modes and
> `ro`, and §11's enrichment field are now implemented — see §12.

### 8.1 The legacy formula was a tree, not text

Legacy stored `type.formula` as a **flat array of nodes** —
`{id, op, elem:[childIds], root:true, typeId, val, filter}` — and rendered it as
nested boxes (`calculationEditor.html`). Clicking a box or an empty argument
slot opened a searchable, category-grouped function picker
(`newCalculationNode.*`, `newCalculationNodeSearch.*`). **There was no text
syntax at all**; the graphical builder *was* the formula language.

The new platform is the mirror image: a text formula parsed into an AST. Nothing
of the graphical builder has been replicated. See §9 for what that costs and the
options.

Two supporting features went with it and are also absent:

- **`calculationHistory`** — the last 10 evaluations per field were stored with
  the **value at every node** plus per-step errors, rendered as an indented
  trace. This is a debugger, and it is the single most useful thing the old
  editor had. Our `#ERR:` string says *that* a formula failed, never *where*.
- **`calcExplain`** — an inline icon on computed cells that explained the
  formula to a reader who is not the app's designer.

### 8.2 Calculation modes are missing

Legacy had four flags on a field (`src/imports/app/client/edition/appType.html`):

| Legacy flag | Meaning | Here |
| --- | --- | --- |
| `calc` | Recompute on every write. | `config.mode: "auto"` (default). |
| `initcalc` | Compute **once, on create**; the value is then editable by hand. | `config.mode: "init"`. Hand corrections survive ordinary writes, dependency recomputes AND explicit recalculation. |
| `manualcalc` | Compute **only** when a person asks; never on write. | `config.mode: "manual"` — computed by the recalculate action only. |
| `ro` | Read-only field. | `config.readOnly` on any field: write-once, enforced server-side for everyone including admins (`readOnlyFieldErrors`). |

Implemented through `FieldTypePlugin.shouldCompute(config, phase)` with phases
`create | write | recalculate` — a generic SDK hook, so any computed field type
can opt out of phases, not just calculation.

### 8.3 Function-library parity

Legacy's inventory lists **249** entries, but **70 of them are `addressInfo*`** —
accessors into one reverse-geocoding API response (OpenCage: `annotations`,
`what3words`, `qibla`, `UNM49`, `roadinfo`, sun times, currency metadata). Those
are network calls, not functions, and they violate §4 determinism; they belong
behind a connector or an enrichment field, not in the formula library. Excluding
them, legacy had roughly **179** functions against our **286**.

Still genuinely missing, in rough order of usefulness:

| Missing | Legacy name(s) | Note |
| --- | --- | --- |
| Audit-column access | `metafield` `internalfield` | Cannot read `createdAt`/`createdBy`/`updatedAt`/`updatedBy` from a formula at all — `compute()` only receives the entry's `data`. |
| Filtering a record set | `search` `fieldTest` | Needs the `records()` accessor from §7. |
| Range test | `between` `betweenIncluding` | Trivial, and common. |
| Business arithmetic | `crossMultiply` `progressPercent` `numberFormat` | `crossMultiply` is the rule of three — a genuinely popular one. |
| Duration/event maths | `getDuration` `durToDecHrs` `makeEvent` `eventTo*` | Legacy had a start+end "event" composite; we have separate `datetime`/`duration` fields. |
| Sub-day boundaries | `startOf_hour` … `endOf_second` | We stop at `startofday`. |
| Text long tail | `sprintf` `dedent` `strLeft` `strRight` `strLeftBack` `strRightBack` `toSentence` `toSentenceSerial` `cleanDiacritics` `naturalSort` `split` `slice` | `words()` covers `split`; the rest are real gaps. |
| Object/array | `setField` `equalObjects` `ensureArray` `size` `sortObject` | `setField` and deep equality are the only substantive ones. |

`rand` / `randInt` exist in legacy and are **deliberately not** ported — see §4.

## 9. Ways to author a formula

Text is the only option today. The realistic choices, and what each costs:

1. **Text editor with real assistance** (autocomplete on `{{`, function
   signatures, inline evaluation against a sample row, error underlining).
   Cheapest by far, and it makes the existing 286 functions discoverable —
   which they currently are not, since the config editor is a bare `<textarea>`.
2. **Graphical node builder**, as legacy had. Serves the non-technical majority
   this platform targets. It does **not** need a second formula language: it can
   read and write the same text formula through the existing parser (the AST is
   already there — it only needs a serialiser back to text), so both editors
   stay two views of one artefact and neither can drift.
3. **Natural language → formula**, which already exists
   (`POST …/ai/formula`, wired to `AiSchemaTools`) but is a one-shot generator,
   not an editor.
4. **Step-by-step trace**, legacy's `calculationHistory`. Independent of which
   editor is used, and the thing that turns a wrong result into a fixable one.

These are not alternatives to choose between — 1, 3 and 4 compose, and 2 is a
different *view* of the same formula rather than a different formula system.
Separate plugins are the wrong unit here: an editor is a UI over the one
language, and shipping two languages would fragment every app's formulas.


## 10. Storage: the tree is canonical

A formula is stored as JSON, in `config.tree`:

```json
{ "v": 1, "root": {
  "kind": "binary", "op": "*",
  "left":  { "kind": "field", "field": "f-price" },
  "right": { "kind": "field", "field": "f-qty" }
} }
```

`config.formula` (text) remains as the compatibility spelling and is what the
AI generator and imports produce; the type routes parse it into a tree on save,
so whichever editor wrote it, the stored shape is the same. `formulaOf()` is the
single function that knows this — everything else goes through it.

Node kinds: `literal` (string / finite number / boolean / null), `field`
(`{field: "<field id>"}`), `call`, `binary`, `unary`. Every node may carry an
optional `id`, which belongs to the **editor** (selection, undo, the per-node
trace) — the parser never mints one, because that would make text→tree
non-deterministic and the certification digest hashes this structure.

**Text is a projection, and the round-trip is tested.** For every formula in
`ast.test.ts`, `parse(print(parse(f)))` equals `parse(f)` and evaluates
identically. That property is what lets a text editor and a graphical editor be
two views of one formula instead of two formats that drift.

### Differences from legacy

Legacy stored a **flat array** of nodes pointing at each other by id
(`{id, op, elem:[childIds], root:true}`). A tree instead, because a flat array
can hold orphans, dangling child ids and two roots — none of which a tree can
represent — and because a tree diffs meaningfully in config history where a
reordered array does not. Operators also stay as `binary`/`unary` nodes rather
than being desugared into `add(…)`/`mult(…)` calls the way legacy did, so
printing a tree returns what the author wrote.

## 11. External APIs in formulas

Wanting them is right — geocoding, exchange rates, VAT-number validation,
company lookups all genuinely broaden what an app can do. The problem is not the
capability, it is the **call site**. Legacy put the fetch inside the formula
function, and its own source shows what that cost
(`legacy/…/calculationsFunctions.js`, `addressInfo`):

```js
// cache this if too many repeated calls with the same search string   ← never done
const response = await HTTP.get('https://api.opencagedata.com/…?key=' + KEY + '&q=' + addr);
// on failure: email the Simitless team
//   "Max quotas may have been reached … (REMINDER: KEY IS PUBLIC WHILE FREE...)"
```

One shared hardcoded key, no cache, and quota exhaustion handled by emailing the
vendor. That is what a network call in a formula function turns into.

### What breaks, specifically

1. **The write path blocks.** `compute()` is synchronous and runs inside the
   entry write. Making it async makes p99 write latency the third party's p99;
   a 10k-row import becomes 10k inline HTTP calls.
2. **Recomputation stops reproducing.** This is the one that matters
   commercially. Values are stored, `entries_history` is hash-chained, and the
   certification story is "you can reproduce this value." If a cell came from an
   API response and the API changes or disappears, recomputation returns
   something else and the audit trail no longer verifies.
3. **Fan-out.** Recompute is transitive (`recompute.ts` walks dependents), so one
   edit can trigger many recomputes and therefore many billed API calls.
4. **Silent degradation.** A recompute triggered by an unrelated change can turn
   a previously-good cell into `#ERR:` because a third party was down.
5. **Secrets leak.** A key inside a formula travels into app exports, templates,
   config history and the definition JSON.
6. **SSRF.** A user-authored URL in a formula is a server-side request to an
   arbitrary host — including cloud metadata endpoints and the internal network.

### The shape that works

Separate **fetching** from **computing**, and let formulas read the result:

- The fetch is declared on an **enrichment field**, not written inline in a
  formula. Its source is a registered connector kind (we already have
  `ConnectorPlugin` and `connector-http`), never a user-supplied URL — which
  removes the SSRF and puts credentials in connector config, where they are
  already stored and purged, instead of in a formula string.
- Its input is an ordinary **formula** over the row (deterministic, e.g.
  `concat({{f-street}}, ", ", {{f-city}})`), so all of §1–§9 is reused.
- The fetch runs **out of band** after the write, not in it, and only when the
  input's value actually changes or someone asks for a refresh. Same job queue
  shape as the existing recompute pass.
- The response is **stored** as a normal value with provenance (`source`,
  `fetchedAt`, and a hash of the input). Reproducibility is restored, because
  what you reproduce is the stored fact, not the live API.
- Formulas then read that field like any other, so
  `distance({{f-geocoded}}, {{f-site}})` works and stays pure.

Legacy's 70 `addressInfo*` accessors collapse to one enrichment field plus the
existing `getfield()` — and gain caching, a per-workspace key, and an audit
trail they never had.

## 12. Implemented on top of the tree storage

- **Graphical node builder** (`plugins/field-calculation/src/builder.tsx`):
  Builder/Text toggle in the calculation ConfigEditor; nested clickable nodes,
  a searchable picker (sibling fields, operators, literals, the full catalogue
  from `catalog.ts` — locked to the registered library by `catalog.test.ts`).
  Both views write `config.tree` + `config.formula` together through the one
  parser/printer. Node addressing is by child-index path.
- **Per-node trace** (`evaluateFormulaTraced`,
  `POST …/types/:typeId/formula-trace`): every sub-expression's value keyed by
  the same paths, evaluated against a real entry (cross-entry context resolved)
  or sample values; surfaced as "▶ Test formula" with per-node value badges and
  errors localised to the failing node. Replaces legacy `calculationHistory`
  with an on-demand debugger instead of a stored last-10.
- **Calculation modes + read-only** — see §8.2 table above.
- **Enrichment field** (`@simitless/field-enrichment` +
  `modules/entries/enrich.ts`): the §11 design as shipped. Input is a formula
  (tree-canonicalised like any other), the fetch runs out of band after the
  write through the connector-http SSRF guard, refetches only when
  `hash(input + source)` drifts (or on explicit recalculate, which forces),
  failures land on the cell as a visible error instead of failing saves, and
  the stored value carries `input`/`source`/`fetchedAt` provenance. Enrichment
  fields are implicitly read-only through the API so provenance cannot be
  forged. Formulas read the result like any value: `getfield({{f-geo}}, "lat")`.
