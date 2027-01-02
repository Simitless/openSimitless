/**
 * Replace every occurrence of the mapped ids in one simultaneous pass.
 *
 * Sequential replaceAll is unsafe here: definitions may use short
 * placeholder ids ("t1", "f2" — the AI/MCP convention), and a later
 * pattern can match inside a UUID produced by an earlier replacement
 * (hex strings contain "f1" all the time). A single alternation pass,
 * longest pattern first, never re-scans its own output.
 *
 * ## Two kinds of id, two ways to look for them (B162)
 *
 * An id the platform minted is found wherever it appears, as raw text: it is
 * long and random, so it is never part of anything else, and a backup carries
 * it in places no list of ours would name.
 *
 * An id somebody **invented** is a word, and the app is full of words. The
 * same raw replacement turned `"required":true` into `"required":typ_…ue` for
 * a table called `tr` (the import answered 500), and "Nb cotations" into
 * "Nb typ_…ations" for one called `cot`, which nothing reported at all. Those
 * are replaced only where an id can be.
 */
export function remapIdsInJson(serialized: string, idMap: Map<string, string>): string {
  if (idMap.size === 0) return serialized;
  const invented = [...idMap.keys()].filter((id) => id.length < UNMISTAKABLE_LENGTH);
  const swap = (match: string) => idMap.get(match) ?? match;
  // Backups, exports and legacy imports: nothing invented, so no parsing of
  // what may be a whole workspace's records.
  if (invented.length === 0) {
    const pattern = new RegExp(alternation([...idMap.keys()]), "g");
    return serialized.replace(pattern, swap);
  }

  const minted = [...idMap.keys()].filter((id) => id.length >= UNMISTAKABLE_LENGTH);
  const word = alternation(invented);
  // Inside a longer string an invented id is a reference in two places only: a
  // `{{token}}`, alone or before a dot or a pipe, and a quoted argument, as in
  // `backlinks("f3", "f4")`.
  const token = [
    ...(minted.length > 0 ? [alternation(minted)] : []),
    `(?<=\\{\\{\\s*)(?:${word})(?=\\s*(?:\\}\\}|[.|]))`,
  ];
  const quoted = [`(?<=")(?:${word})(?=")`, `(?<=')(?:${word})(?=')`];
  const inProse = new RegExp(token.join("|"), "g");
  const inCode = new RegExp([...token, ...quoted].join("|"), "g");
  const text = (value: string) => idMap.get(value) ?? value.replace(inCode, swap);

  const walk = (value: unknown, key?: string): unknown => {
    if (typeof value === "string")
      // A title may hold a token ("Order {{f1}}") and is never itself an id.
      return key && LITERAL_KEYS.has(key) ? value.replace(inProse, swap) : text(value);
    // The items of a list are what its key says they are.
    if (Array.isArray(value)) return value.map((item) => walk(item, key));
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        // A map keyed by field id (column widths, a form's layout) is keyed by
        // the new ids too; a word this format itself uses as a key is not one.
        FORMAT_KEYS.has(name) ? name : text(name),
        walk(item, name),
      ]),
    );
  };
  return JSON.stringify(walk(JSON.parse(serialized)));
}

/**
 * From this length an id is one a machine made: legacy's are seventeen random
 * characters, a UUID thirty-six, ours thirty. Nobody types sixteen by hand
 * where `t1` will do, and one who does has written something as unlikely to
 * turn up inside another word.
 */
const UNMISTAKABLE_LENGTH = 16;

/** Never an id as a whole, however alike: what people read, and the names of plugins. */
const LITERAL_KEYS = new Set([
  "name",
  "description",
  "label",
  "title",
  "icon",
  "kind",
  "viewKind",
  "options",
  "placeholder",
  "help",
]);

/** Keys of the definition itself, which an invented id may well be spelled as. */
const FORMAT_KEYS = new Set([
  ...LITERAL_KEYS,
  "id",
  "typeId",
  "parentId",
  "targetTypeId",
  "fieldId",
  "config",
  "sortOrder",
  "types",
  "perspectives",
  "dashboards",
  "workflows",
  "entries",
  "data",
  "mainView",
  "version",
  "labels",
  "formula",
  "required",
  "steps",
  "widgets",
  "trigger",
  "isDefault",
  "isShared",
]);

function alternation(ids: string[]): string {
  return [...ids]
    .sort((a, b) => b.length - a.length)
    .map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
}
