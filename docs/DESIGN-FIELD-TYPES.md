# Design for review — typing field values

**Status: proposal. Nothing here is built.** Every claim about what TypeScript
can and cannot do was checked by compiling it, and §8 says how to reproduce
each check.

The question: legacy predates TypeScript, and this platform has it. Can a field
kind declare the type it stores, and can that be propagated so a `number` field
is known to hold a number?

---

## 1. What exists today

- `FieldValue = unknown` and `FieldConfig` is
  `{ required?: boolean; [key: string]: unknown }`.
- Across 44 plugins there are **41 hand-written runtime narrowings**
  (`typeof value === "number"` and friends).
- **No plugin uses zod**, though zod is the validation backbone everywhere else
  and the OpenAPI document is already derived from it.

So the value axis is untyped by construction, and the config axis is worse: the
index signature means `config.mim` is a valid expression that yields `unknown`.
A typo in a config key is invisible to the compiler today.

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

## 6. The one place the original idea works exactly as imagined

Internal platform code cannot know an app's schema. **An API consumer can** —
it is fixed at the moment they generate a client.

The platform already publishes `GET /api/openapi.json`, derived from the same
zod schemas. Give a field kind a value schema and the document can describe
field values; from there a generated per-app client makes

```ts
entry.data.typ_124   // number
```

literally true, because the generator read that app's schema and emitted types
for it. That is a product feature — a typed SDK per app, the thing Airtable and
Xata sell — and it falls out of this work rather than needing its own.

Worth separating in the mind: the platform is generic and stops at `Cell`; a
client is specific and can go all the way.

## 7. Cost, risk and sequencing

- **44 plugins** to migrate. Mechanical, but each needs its value schema chosen
  deliberately — several kinds are legitimately loose (JSON blobs, relation
  arrays, file references) and should stay loose rather than be forced.
- **A breaking SDK change.** M44's direction is third-party plugins, so this is
  much cheaper before any exist — the same argument as doing the storage rework
  while there are no users.
- **Sequence it after the storage refactor** in DESIGN-STORAGE.md §9b. That one
  already rewrites every record-data path; two large sweeps of the same code in
  flight at once is how conflicts and silent mistakes happen.
- **Migrate one plugin per commit**, not all 44 in one — the registry can hold
  old-style and new-style plugins side by side during the transition.

## 8. Reproducing the checks

- Union does not narrow across objects: a `FieldRow` with `kind`, a
  `Record<string, FieldValue>`, and an `if (field.kind === "number")` — expect
  `TS2322`.
- Discriminated `Cell` does narrow: the mapped type in §2, `switch (cell.kind)`,
  calling a kind-specific method in each arm — expect a clean compile.
- Inference through `defineFieldType`: declare the generics as
  `VS extends z.ZodTypeAny` and use `z.infer<VS>` in the hooks. Declaring
  `V` directly and writing `value: z.ZodType<V>` does **not** infer — it was the
  first thing I tried, and every hook parameter came back `unknown`.
- What it catches: mistype a config key and call a string method on a number
  field's value; expect `TS2339` on both.

## 9. Open questions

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
