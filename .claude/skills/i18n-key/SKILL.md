---
name: i18n-key
description: Add or translate user-facing UI strings across all twelve locales of the Simitless Platform web app (cy, de, en, es, fi, fr, gd, hu, nb, pt, sco, sv). Use this whenever adding a button label, heading, hint, error message, empty-state or any other visible text to apps/web, whenever a test fails with "is missing keys" or "has unknown keys", and whenever the user mentions translations, locales, i18n or a new string — a key added to en.ts alone fails the build, so this is the normal way to add UI text here, not an optional extra step.
---

# Adding a UI string

`apps/web/src/i18n/` holds twelve dictionaries, and `i18n.test.ts` asserts they
agree: every key in `en.ts` exists in every other one, no dictionary carries a
key English lacks, `{placeholders}` match English exactly, and no value is
empty. So a key added to `en.ts` alone does not "work in English for now" — it
fails the build. Twelve is also enough files that hand-editing reliably misses
one, which is why this skill bundles a script rather than a checklist.

## The locales

`cy` Welsh · `de` German · `en` English · `es` Spanish · `fi` Finnish ·
`fr` French · `gd` Scottish Gaelic · `hu` Hungarian · `nb` Norwegian Bokmål ·
`pt` Portuguese · `sco` Scots · `sv` Swedish

The four small ones are not decoration — Welsh, Gaelic and Scots are part of
what this platform is for, and machine-flavoured filler in them is more
insulting than an English fallback would have been. Translate them with the same
care as French.

## How

Write one JSON file, key-major — that is the order translation actually happens
in, since you hold one English string in your head and say it twelve times:

```json
{
  "comment": "Research consent (M37 phase 0)",
  "keys": {
    "research.title": { "en": "Research & improvement", "fr": "Recherche et amélioration", "…": "…" },
    "research.consentHint": { "en": "Shares the shape of what you build — never the data inside.", "…": "…" }
  }
}
```

Then:

```sh
python3 .claude/skills/i18n-key/scripts/add_keys.py strings.json --dry-run   # check first
python3 .claude/skills/i18n-key/scripts/add_keys.py strings.json
pnpm format
pnpm --filter @simitless/web test
```

The script refuses to write if anything would fail the test — a missing locale,
a mismatched placeholder, an empty value, a key that already exists, or a raw
double quote in a value (the dictionaries are double-quoted TypeScript). A
failure costs a second; the same failure found by `pnpm test` costs a build. It
appends to the end of each dictionary under the comment you gave, which is where
new groups have always gone, and leaves formatting to `pnpm format`.

`--dry-run` first is worth the extra command. It is the only chance to see all
twelve problems at once instead of one per run.

## Writing the strings

**Key names are dotted and grouped by surface** — `auth.signIn`,
`wsSettings.saveProfile`, `importV1.button`. The prefix is how somebody finds
every string on a screen; invent a new prefix for a new surface rather than
stretching an existing one.

**Say what the button does, not what it is.** "Import from v1" beats "Import".
The dictionaries are read out of context by translators, so a label that only
makes sense beside its icon cannot be translated well.

**Placeholders are `{name}`** and must appear in every language, though word
order will differ — that is the point of having them. Keep them semantic
(`{count}`, `{language}`) so a translator can move them.

**Interpolate values, do not concatenate sentences.** Two keys glued together in
JSX produce a word order that is wrong in most of these languages. One key with
a placeholder can be reordered; two cannot.

## When a test is already failing

`i18n.test.ts` names the locale and the keys. `is missing keys` means the key
exists in English and not there — add it. `has unknown keys` means the reverse:
a key was removed from English, or misspelt in that file, and the fix is usually
to delete it rather than to add it back to English. `params placeholders match`
means a `{placeholder}` was translated, dropped, or renamed.

## Where the strings are used

`useT()` from `apps/web/src/i18n` returns the lookup: `t("auth.signIn")`, or
`t("lang.suggest", { language: "Français" })` when a key has placeholders. Server
strings are a separate matter — those are English-only today and belong in the
code that produces them.
