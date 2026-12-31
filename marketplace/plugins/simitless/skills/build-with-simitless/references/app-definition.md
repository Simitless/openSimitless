# The app definition, in detail

Read this when writing the JSON, and especially before using a select, a
relation or a calculation — those four are where a definition gets refused.

## Contents

- [The envelope](#the-envelope)
- [Types: tables and fields are the same shape](#types-tables-and-fields-are-the-same-shape)
- [Config by kind](#config-by-kind)
- [Field kinds worth knowing](#field-kinds-worth-knowing)
- [Views (perspectives)](#views-perspectives)
- [Writing records](#writing-records)
- [Getting an existing app's definition](#getting-an-existing-apps-definition)

## The envelope

```json
{
  "version": 1,
  "name": "App name",
  "icon": "📦",
  "labels": ["ops"],
  "types": [],
  "perspectives": [],
  "dashboards": [],
  "workflows": [],
  "mainView": null,
  "config": null
}
```

Only `version`, `name` and `types` are needed; the rest default. `icon` is one
emoji. Unknown keys are dropped rather than refused, so a definition written for
a newer instance still imports on an older one.

`POST /api/workspaces/<ws>/applications/import` with that body creates the app.
It is all-or-nothing: a refused definition leaves nothing behind.

## Types: tables and fields are the same shape

One flat array, one tree. Every node:

```json
{ "id": "t1", "parentId": null, "kind": "object", "name": "Members", "config": {}, "sortOrder": 0 }
```

| | |
| --- | --- |
| `kind: "object"` | a **table** (holds records) |
| any other kind | a **field** |
| `parentId: null` | a top-level table |
| `parentId` = a table id, on a field | that field belongs to that table |
| `parentId` = a table id, on an `object` | a **sub-table** nested in it |
| `sortOrder` | order within the parent; fields render in this order |

`id` values are placeholders you invent (`"t1"`, `"f2"`, `"members"` — anything
unique in the payload, under sixteen characters). On import the platform mints real typed ids
(`typ_01k2m9…`) and rewrites every reference, including `targetTypeId` inside a
relation's config and `{{id}}` tokens inside a formula. This is why relations
work in a single payload and why you must not use real ids from another app.

A sub-table is how "many of these per one of those" is modelled — dues per
member, lines per order. The UI shows it inside the parent record, and each of
its records carries a `parentId` naming the parent **record**.

## Config by kind

Most kinds need no config. These are the ones that do, and a wrong shape is
refused with `field configuration is invalid — …` rather than ignored.

```jsonc
// Selects: a list of plain strings.
{ "kind": "dropdownselect", "config": { "options": ["New", "Active", "Closed"] } }
{ "kind": "buttonselect",   "config": { "options": ["Low", "High"] } }

// Named selects: ONE STRING per option, stored value and label around a pipe.
// Not an array of objects — that is refused.
{ "kind": "namedselect",      "config": { "options": ["new | Nouveau", "done | Terminé"] } }
{ "kind": "multinamedselect", "config": { "options": ["a | Option A", "b | Option B"] } }

// Index select: stores the position; options are the labels.
{ "kind": "indexselect", "config": { "options": ["Low", "Medium", "High"] } }

// Relations: point at a table id from the same payload.
{ "kind": "objectselect", "config": { "targetTypeId": "t1" } }   // one
{ "kind": "multiselect",  "config": { "targetTypeId": "t1" } }   // many

// Calculation: a formula over other fields, by placeholder id.
{ "kind": "calculation", "config": { "formula": "round({{f3}} * 1.2, 2)" } }

// Numbers with bounds.
{ "kind": "slider", "config": { "min": 0, "max": 100, "step": 5 } }
{ "kind": "rating", "config": { "max": 5 } }
```

Keys that work on **any** field, and are worth using:

| key | effect |
| --- | --- |
| `required: true` | the form refuses an empty value |
| `unique: true` | refuses a duplicate within the table |
| `readOnly: true` | shown, never edited by hand |
| `description` | help text under the input |
| `defaultValue` | pre-filled on a new record |
| `indexed: true` | index the column — worth it on a field people filter or sort by constantly |

On a **table** (`kind: "object"`), config carries the table's own options:
`displayFields` (an ordered list of field ids that make a record's label — set
this, it is what relations and search show), `pageSize`, `displayColorField`.

## Field kinds worth knowing

Ask the instance for the authoritative list (`GET /api/meta/field-types`); this
is the shortlist that covers most apps.

**Text** `text` · `textblock` (multi-line) · `richtext` (formatted) · `email` ·
`url` · `tel` · `password` (masked everywhere, including labels and search)

**Numbers** `number` · `money` · `slider` · `rating` · `order` (manual
ordering) · `identicode` (auto-numbered reference, `INV-0001`) · `calculation`

**Dates** `date` (a calendar day, `"2026-08-09"`) · `datetime` (a UTC instant,
`"2026-08-09T14:30:00.000Z"`) · `time` · `duration` (seconds) · `startend`
(`{"start": "…Z", "end": "…Z"}` — an event, and what calendar views draw)

**Choice** `checkbox` · `toggle` · `dropdownselect` · `buttonselect` ·
`namedselect` · `indexselect` · `tags` (free-form list) · `categoriestags`

**Links** `objectselect` / `multiselect` (records in another table) ·
`userselect` (a member of the workspace)

**Files & places** `file` · `image` · `audio` · `video` · `latlng` ·
`latlngmap` · `geoshape` · `postal` · `timezone` · `color` · `barcode`

## Views (perspectives)

A table opens as a table. Any other look — kanban, calendar, cards, gallery,
map, tree, folder — is a **perspective**, and one can be the table's default:

```json
{
  "perspectives": [
    { "id": "p1", "typeId": "t1", "name": "Board", "viewKind": "kanbanlist",
      "config": {}, "isDefault": true, "isShared": true, "sortOrder": 0 }
  ]
}
```

Set one when the data has an obvious shape — a status field wants a kanban, a
date range wants a calendar, images want a gallery. It is the cheapest thing in
the whole definition that makes the app look designed rather than generated.

A view's `config.filterTree` narrows it: `{"match":"all","conditions":[{"fieldId":
"<due>","op":"lt","value":"today"}]}`. On a date, a date & time, an event or a
calculated date, `value` is a day (`2026-08-04`) or one counted from today:
`today`, `yesterday`, `tomorrow`, `today-7`, `today+30`. Use those for anything
like "overdue" or "due this week"; a fixed date is wrong the day after.

## Writing records

```
POST /api/workspaces/<ws>/applications/<app>/entries
{ "typeId": "typ_…", "data": { "<fieldId>": value }, "parentId": "rec_…" }
```

`data` is keyed by **real field id**, which exists only after the import — read
the schema back with `GET …/applications/<app>/types` first. `parentId` is
required for a sub-table record and names the parent **record**.

Value shapes follow the kind: a `date` is `"YYYY-MM-DD"`, a `datetime` is a UTC
instant ending in `Z`, a `startend` is `{start, end}`, a relation is the target
record's id (or an array of them for `multiselect`), `tags` is an array of
strings, `money`/`number` are numbers not strings.

Reading records back gives each value wrapped as `{"kind": "text", "value": "…"}`
— the kind travels with the value so a client can render it without the schema.
Unwrap `.value` when you just want the data.

## Getting an existing app's definition

```
GET /api/workspaces/<ws>/applications/<app>/definition
```

Returns the same format, with real ids. Useful to copy an app, to use one as a
template, or to read a working example of something before writing your own —
which is usually faster than reasoning about the format from this document.
