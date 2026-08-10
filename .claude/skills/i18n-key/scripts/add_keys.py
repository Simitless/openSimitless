#!/usr/bin/env python3
"""Add UI strings to every locale dictionary at once.

The web app ships twelve languages and `i18n.test.ts` asserts that they agree:
every key in `en.ts` exists everywhere, no dictionary carries a key English
lacks, `{placeholders}` match English exactly, and no value is empty. Editing
twelve files by hand is how one of them gets missed, so this does the edit and
checks those four rules *before* writing anything — a failure here costs a
second, the same failure in `pnpm test` costs a build.

Input is one JSON file, key-major, because that is the order translation
actually happens in: you hold one English string in your head and say it twelve
times.

    {
      "comment": "Research consent (M37 phase 0)",
      "keys": {
        "research.title": {"en": "Research & improvement", "fr": "…", ...},
        "research.consent": {"en": "…", "fr": "…", ...}
      }
    }

Usage:  python3 add_keys.py strings.json [--repo /path/to/repo] [--dry-run]
"""

from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys

LOCALES = ["cy", "de", "en", "es", "fi", "fr", "gd", "hu", "nb", "pt", "sco", "sv"]

PLACEHOLDER = re.compile(r"\{\w+\}")


def placeholders(text: str) -> list[str]:
    return sorted(PLACEHOLDER.findall(text))


def check(payload: dict, existing: dict[str, set[str]]) -> list[str]:
    """Everything `i18n.test.ts` will assert, said now instead of in CI."""
    problems: list[str] = []
    keys = payload.get("keys") or {}
    if not keys:
        problems.append("no keys in the payload")
    for key, translations in keys.items():
        if not isinstance(translations, dict):
            problems.append(f"{key}: expected an object of locale → string")
            continue
        missing = [locale for locale in LOCALES if locale not in translations]
        if missing:
            problems.append(f"{key}: missing {', '.join(missing)}")
        unknown = [locale for locale in translations if locale not in LOCALES]
        if unknown:
            problems.append(f"{key}: unknown locale(s) {', '.join(unknown)}")
        english = translations.get("en", "")
        for locale, value in translations.items():
            if not isinstance(value, str) or not value.strip():
                problems.append(f"{key}/{locale}: empty")
                continue
            if '"' in value:
                problems.append(f"{key}/{locale}: contains a double quote — use “ ” or escape it")
            if locale != "en" and placeholders(value) != placeholders(english):
                problems.append(
                    f"{key}/{locale}: placeholders {placeholders(value)} "
                    f"do not match English {placeholders(english)}"
                )
        # Reported once, not once per locale: a key that exists at all exists in
        # all twelve, so twelve identical lines would bury the other problems.
        already = [locale for locale in LOCALES if key in existing.get(locale, set())]
        if already:
            where = "all twelve" if len(already) == len(LOCALES) else ", ".join(already)
            problems.append(f"{key}: already present ({where}) — edit it in place instead")
    return problems


def keys_in(text: str) -> set[str]:
    return set(re.findall(r'^\s*"([^"]+)":', text, flags=re.MULTILINE))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("payload", help="JSON file: {comment?, keys: {key: {locale: value}}}")
    parser.add_argument("--repo", default=os.getcwd(), help="repo root (default: cwd)")
    parser.add_argument("--dry-run", action="store_true", help="check only, write nothing")
    args = parser.parse_args()

    base = os.path.join(args.repo, "apps/web/src/i18n")
    if not os.path.isdir(base):
        print(f"no locale directory at {base} — is --repo the repo root?", file=sys.stderr)
        return 2

    with io.open(args.payload, encoding="utf-8") as handle:
        payload = json.load(handle)

    sources = {}
    existing = {}
    for locale in LOCALES:
        path = os.path.join(base, f"{locale}.ts")
        with io.open(path, encoding="utf-8") as handle:
            sources[locale] = handle.read()
        existing[locale] = keys_in(sources[locale])

    problems = check(payload, existing)
    if problems:
        print("Refusing to write:", file=sys.stderr)
        for problem in problems:
            print(f"  - {problem}", file=sys.stderr)
        return 1

    comment = str(payload.get("comment") or "").strip()
    order = list(payload["keys"].keys())
    for locale in LOCALES:
        block = "\n"
        if comment:
            block += f"  // {comment}\n"
        for key in order:
            block += f'  "{key}": "{payload["keys"][key][locale]}",\n'
        # English closes with `} as const;` (it is the type source); the rest
        # close with a plain `};`.
        closer = "} as const;" if locale == "en" else "};"
        text = sources[locale]
        index = text.rindex(closer)
        sources[locale] = text[:index] + block + text[index:]

    if args.dry_run:
        print(f"OK — {len(order)} key(s) × {len(LOCALES)} locales, nothing written")
        return 0

    for locale in LOCALES:
        path = os.path.join(base, f"{locale}.ts")
        with io.open(path, "w", encoding="utf-8") as handle:
            handle.write(sources[locale])
    print(f"Added {len(order)} key(s) to {len(LOCALES)} locales. Run `pnpm format` next.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
