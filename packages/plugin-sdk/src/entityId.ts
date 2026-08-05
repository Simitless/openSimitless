/**
 * The ONE definition of what an entity id looks like (docs/IDS.md): a
 * TypeID — short lowercase prefix, underscore, 26-char Crockford-base32
 * UUIDv7 suffix (first char ≤ "7" per the spec's two leading zero bits).
 *
 * Lives in the plugin SDK because plugins validate reference values (user
 * ids, record ids), so the id *shape* is contract surface; the registry of
 * prefixes and the semantic validators live in @simitless/core, which
 * derives them from these patterns. Embed `ENTITY_ID_PATTERN` when composing
 * larger regexes (e.g. template placeholders).
 *
 * It is its own leaf module rather than a few lines of `index.ts` so that
 * sibling modules can depend on it without importing the SDK's own barrel —
 * `embed.ts` needs the shape to decide whether an attribute is an id, and a
 * module that imports the barrel that re-exports it is a cycle waiting to
 * bite the first person who moves a `const` above a function.
 */
export const ENTITY_ID_SUFFIX_PATTERN = "[0-7][0-9a-hjkmnp-tv-z]{25}";
export const ENTITY_ID_PATTERN = `[a-z]{2,4}_${ENTITY_ID_SUFFIX_PATTERN}`;
export const ENTITY_ID_RE = new RegExp(`^${ENTITY_ID_PATTERN}$`);
