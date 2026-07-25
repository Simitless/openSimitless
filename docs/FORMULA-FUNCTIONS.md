# Formula functions — inventory and gap analysis

The `calculation` field type evaluates a formula per record through a safe Pratt
parser (no `eval`). This documents **what exists today**, two structural
findings, and **what to add** to close the gap with Excel / Airtable.

Source: `plugins/field-calculation/src/evaluator.ts` (`FUNCTIONS` map).

## 1. What exists — 137 functions

| Category | Functions |
| --- | --- |
| **Math** (24) | `abs` `ceil` `ceilto` `floor` `floorto` `round` `trunc` `sign` `mod` `clamp` `sqrt` `cbrt` `square` `cube` `pow` `exp` `hypot` `log` `log2` `log10` `sum` `avg` `min` `max` |
| **Money** (6) | `percent` `formatmoney` `roundmoney` `vat` `withvat` `withoutvat` |
| **Text — case** (10) | `upper` `lower` `capitalize` `decapitalize` `swapcase` `titleize` `camelize` `classify` `dasherize` `underscored` |
| **Text — shape** (16) | `trim` `ltrim` `rtrim` `clean` `pad` `lpad` `rpad` `truncate` `chop` `repeat` `surround` `quote` `unquote` `splicetext` `insertinstring` `reversetext` |
| **Text — inspect** (11) | `length` `contains` `startswith` `endswith` `indexin` `countchar` `chars` `words` `splitlines` `initials` `levenshtein` |
| **Text — transform** (7) | `replaceall` `slugify` `humanize` `striptags` `escapehtml` `unescapehtml` `concat` |
| **Date/time** (21) | `now` `today` `year` `quarter` `month` `day` `hour` `minute` `second` `weekday` `weeknumber` `daysinmonth` `startofmonth` `endofmonth` `dateadd` `datediff` `formatdate` `timestamp` `fromtimestamp` `age` `isweekend` |
| **Logic** (16) | `if` `switch` `and` `or` `not` `xor` `coalesce` `isblank` `isempty` `isnumber` `istext` `isbool` `isarray` `iseven` `isodd` `count` |
| **Array** (20) | `first` `last` `nth` `unique` `compact` `flatten` `sortasc` `sortdesc` `reversearray` `slicearray` `join` `union` `intersection` `without` `includes` `keys` `haskey` `getfield` `predecessor` `successor` |
| **Geo** (3) | `distance` `latof` `lngof` |
| **Language** (2) | `sentiment` `sentimentlabel` |
| **Cross-entry** | `parent()` `ref()` `refs()` `backlinks()` — resolved by the host, not the registry |

The text library is unusually strong (Rails/Inflector-style helpers most
competitors lack). The gaps are concentrated in maths, dates and rollups.

## 2. Structural finding: functions are NOT a plugin extension point

Field types, exporters and connectors are all registered through the plugin SDK
(`PluginManifest.fieldTypes` / `.exporters` / `.connectors`). **Formula
functions are not.** `FUNCTIONS` is a plain object exported from
`@simitless/field-calculation`, so the only way to add one is to edit that
package.

The `calculation` *field type* is a plugin; its *function library* is closed.
That is worth fixing before the list grows much further — the same extension
point would let a vertical package ship domain functions (accounting, GIS,
scientific) without touching core, which is the whole premise of the SDK.

**Suggested shape** — additive, mirroring the existing registries:

```ts
// packages/plugin-sdk
export interface FormulaFunctionPlugin {
  name: string;                      // lowercase identifier used in formulas
  arity?: [min: number, max?: number];
  /** MUST be deterministic — see §4. */
  fn: (...args: Value[]) => Value;
  /** For the function picker + the AI formula prompt. */
  help?: { signature: string; description: string; example?: string };
}
// PluginManifest gains: functions?: FormulaFunctionPlugin[]
```

`routes/ai.ts` already feeds `Object.keys(FUNCTIONS)` to the NL→formula prompt,
so a registry-based list would extend the AI's vocabulary automatically.

## 3. Structural finding: a bad formula 500s every write

`compute()` calls `evaluateFormula` with no `try`/`catch`
(`plugins/field-calculation/src/index.ts`), and `prepareEntryData` does not wrap
it either. A formula that throws — unknown identifier, unterminated string,
`getfield` on a non-object — therefore propagates out of the write path, so
**one broken formula makes every create/update on that table fail with a 500**.

Two fixes, both wanted:

1. **Contain it**: catch inside `compute()` and yield an error marker (e.g.
   `#ERROR`) or `null`, so a bad formula degrades one column instead of
   blocking the table.
2. **Expose it**: add `iferror(value, fallback)` (and `iserror`) so authors can
   handle it deliberately — the single most-used defensive function in Excel.

## 4. The determinism constraint (read before adding functions)

Computed values are **stored** and recomputed on dependency changes, and the
M41 certification digest hashes the configuration. Functions must therefore be
**pure and deterministic** for a given input, or recomputation silently changes
stored data and audit trails stop reproducing.

- `now()` / `today()` already break this mildly — a stored value drifts from
  what a fresh evaluation returns. Acceptable, but it is why an `age()` column
  can disagree with itself between recomputes.
- **Do not add `rand()`, `randbetween()`, `uuid()`** as plain functions. If
  randomness is wanted, it belongs in a *generate-on-create* default (the
  `generateDefault` hook), not in a recomputed formula.

## 5. Gaps — proposed additions (~95 functions)

### Tier 1 — parity essentials (~40)

The functions whose absence is most likely to be noticed. `substring`, `regex*`
and `iferror` are the big three.

| Group | Add | Note |
| --- | --- | --- |
| **Substring** | `substring(text, start, len)` `left` `right` `mid` `find` `search` `substitute` `exact` | **Biggest gap.** `chop` splits into chunks; there is no LEFT/RIGHT/MID today. |
| **Regex** | `regexmatch` `regexextract` `regexreplace` `regexsplit` | Airtable ships these. Must reuse the ReDoS guard from `modules/entries/safeRegex.ts`. |
| **Errors** | `iferror` `iserror` `ifs` | See §3. |
| **Statistics** | `median` `mode` `stdev` `stdevp` `variance` `percentile` `quartile` `product` `counta` `countblank` | Rollups over `backlinks()` are the main use. |
| **Trigonometry** | `sin` `cos` `tan` `asin` `acos` `atan` `atan2` `degrees` `radians` `pi` | Absent entirely; needed for any engineering/scientific app. |
| **Number** | `int` `roundup` `rounddown` `mround` `gcd` `lcm` `factorial` `e` | `roundup`/`rounddown` are the Excel names for the existing `ceilto`/`floorto` — add as aliases. |

### Tier 2 — dates (~14)

| Add | Note |
| --- | --- |
| `date(y,m,d)` `time(h,m,s)` `datevalue(text)` | **No date constructor exists** — you cannot build a date from parts today. |
| `startofweek` `endofweek` `startofyear` `endofyear` `startofday` `endofday` | Only month boundaries exist. |
| `workdays(from,to[,holidays])` `workday(from,n[,holidays])` | Business-day maths — very common in project/HR apps. |
| `dayname` `monthname` | Localised names (the platform has 12 locales). |
| `isleapyear` `isdate` | |

### Tier 3 — rollups over related records (~12)

The highest-leverage group for this platform specifically, because
`backlinks()` already returns record arrays but there is little to *do* with
them beyond `sum`/`count`.

```
sumif(backlinks("orders","total"), ">", 100)
pluck(backlinks("orders"), "amount")
sortby(refs("lines"), "position")
```

`pluck` `sumif` `countif` `averageif` `filterby` `sortby` `groupcount` `any`
`every` `sequence` `rangearray` `maxby` `minby`

### Tier 4 — finance (~12)

Absent entirely, and directly relevant to the invoicing / accounting
positioning (and the NF203-style certification story).

`pmt` `fv` `pv` `rate` `nper` `ipmt` `ppmt` `npv` `irr` `xnpv` `sln` `ddb`

### Tier 5 — encoding, web, misc (~17)

`encodeurl` `decodeurl` `base64encode` `base64decode` `md5` `sha256`
`jsonparse` `jsonstringify` `isemail` `isurl` `isphone` `char` `code`
`tobase` `frombase` `bitand` `bitor`

Plus geo: `bearing` `midpoint` `withinradius`.

## 6. Suggested order

1. **§3 error containment** — a robustness bug, not a feature; do it first.
2. **§2 plugin extension point** — cheaper to introduce now than after another
   100 functions land in one map.
3. **Tier 1** substring + regex + `iferror` — the gaps users hit immediately.
4. **Tier 3** rollups — the differentiated ones, since relations are core here.
5. **Tier 2** dates, then **Tier 4** finance (pairs with the accounting story),
   then **Tier 5**.

Every addition needs a unit test in `evaluator.test.ts` (which currently covers
17 cases) and a line in the function help used by the NL→formula prompt.
