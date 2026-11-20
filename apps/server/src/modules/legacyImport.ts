import { OBJECT_KIND } from "@simitless/core";
import type { AppDefinition } from "./appBundle";
import { readZipEntries, type ZipLimits } from "./zipRead";

/**
 * Reading a Simitless v1 (Meteor) app export, and turning it into one of ours.
 *
 * ## Why this exists
 *
 * COMMERCIAL.md §2bis names the win-back as an importer, a personal letter and
 * a lifetime founder rate. The letter and the rate are somebody else's job;
 * this is the importer, and it is the part that decides whether the letter can
 * honestly say "your app is already there".
 *
 * ## Why it is smaller than it looks
 *
 * The two data models are nearly the same shape, because this platform was
 * ported from that one. A legacy `Type` is a node in a tree that is *either* a
 * table or a field — exactly our `types` row — and the 46 live legacy field
 * codes are the 46 kind names our plugins register, character for character.
 * So the field mapping is the identity function, and the interesting work is
 * in the three places the models genuinely differ:
 *
 * 1. **Which way the parent link points.** Legacy stores a sub-table's records
 *    as an array of ids *on the parent record*; we store `parent_id` on the
 *    child. Converting means reading those arrays and writing them the other
 *    way round — and then dropping the array, which would otherwise be a
 *    field-shaped value in a record that has no such field.
 * 2. **What a table's `as` means.** Legacy put the display kind on the table
 *    itself (`as: 'kanbanlist'`). We put it on a perspective, so a table can
 *    have several. A legacy table becomes an `object` type plus one default
 *    perspective carrying the view kind it used to be.
 * 3. **Where values are keyed.** Our records are keyed by storage key, which
 *    is issued at insert time. This module keys by field id and leaves the
 *    translation to the caller, which is the only place that knows the keys.
 *
 * ## What it refuses to do quietly
 *
 * Somebody moving ten years of work needs to know what did not come with it.
 * Every value this cannot carry is counted into {@link ImportReport} rather
 * than dropped in silence — a partial import nobody was told about is worse
 * than a refusal, because it is discovered months later by a person who has
 * already thrown the old system away.
 */

/** A legacy `types` document, in the fields this conversion reads. */
export interface LegacyType {
  _id: string;
  appId?: string;
  /** The field code, or — for a table — the view kind it displayed as. */
  as?: string;
  name?: string;
  order?: number;
  /** Child type ids, ordered. Present (and meaningful) only on tables. */
  sub?: string[];
  /** Ancestor chain; the last entry is the direct parent. */
  prts?: string[];
  desc?: string;
  help?: string;
  unit?: string;
  /** A width forced by the maker, in twelfths of the row (1–12). */
  forceWidth?: number;
  req?: boolean;
  unique?: boolean;
  ro?: boolean;
  defVal?: unknown;
  pageSize?: number;
  /** Ordered field ids that make a record's label (our `displayFields`). */
  displ?: string[];
  /** Field whose colour tints a record (our `displayColorField`). */
  displc?: string;
  /** Select storage values, and the labels shown for them. */
  values?: unknown[];
  labels?: unknown[];
  colors?: unknown[];
  /** B30's display options; legacy nested them, we flattened them. */
  opts?: Record<string, unknown>;
  [key: string]: unknown;
}

/** A legacy `applications` document, in the fields this conversion reads. */
export interface LegacyApplication {
  _id: string;
  name?: string;
  desc?: string;
  tags?: unknown;
  color?: string;
  lang?: string;
  langs?: string[];
  open?: boolean;
  datatypes?: string[];
  [key: string]: unknown;
}

/** `structure.json` from a `*.simitless.zip`. */
export interface LegacyExport {
  application: LegacyApplication;
  types?: LegacyType[];
  meta?: { typesObjectsList?: string[]; filesTypes?: string[] } & Record<string, unknown>;
  [key: string]: unknown;
}

/** One legacy record: `_id`, bookkeeping, and a value per child type id. */
export interface LegacyRecord {
  _id: string;
  on?: unknown;
  by?: string;
  mod?: unknown;
  modBy?: string;
  [fieldId: string]: unknown;
}

/**
 * An entry on its way in, keyed by **field id** rather than storage key.
 *
 * Deliberately not `SnapshotEntry`: that one documents itself as storage-keyed
 * because it ships beside a definition whose fields carry their keys. Here the
 * keys do not exist yet — they are issued when the app is inserted — so a
 * shared type would be a lie in one of its two uses.
 */
export interface ConvertedEntry {
  id: string;
  typeId: string;
  parentId: string | null;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

/** One thing that did not come across, and how much of it there was. */
export interface ImportSkip {
  /** Machine-readable: `file-values`, `user-references`, `unknown-kind`, … */
  kind: string;
  /** What a person needs to hear, in one line. */
  detail: string;
  count: number;
}

export interface ImportReport {
  tables: number;
  fields: number;
  records: number;
  skipped: ImportSkip[];
}

export interface ConvertedApp {
  definition: AppDefinition;
  entries: ConvertedEntry[];
  report: ImportReport;
}

/**
 * The 23 legacy kinds that hold records rather than a value — `type: 'object'`
 * and `isArray` in `tools/systemfields.js`. Each becomes an `object` type here,
 * plus a default perspective naming the view it used to display as.
 *
 * `table` is absent on purpose: it is our default view, so a legacy table that
 * displayed as a table needs no perspective to say so.
 */
const LEGACY_VIEW_KINDS: Record<string, string> = {
  table: "table",
  tableh: "tableh",
  calendar: "calendar",
  agenda: "agenda",
  cards: "cards",
  cardssm: "cardssm",
  tree: "tree",
  kanbanlist: "kanbanlist",
  indexlist: "indexlist",
  checklist: "checklist",
  bulletlist: "bulletlist",
  orderlist: "orderlist",
  map: "map",
  panel: "panel",
  gallery: "gallery",
  cardgallery: "cardgallery",
  minicardgallery: "minicardgallery",
  folder: "folder",
  audiolist: "audiolist",
  videolist: "videolist",
  fullcontent: "fullcontent",
  discussion: "discussion",
  /**
   * Legacy's `namedlink` was a one-record sub-table with an auto title and url
   * — `maxItems: 1` — while ours is a *field* holding `{url, name}`. Mapping
   * the table onto the field would rewrite the structure and throw away
   * whatever the maker had added to it; `panel` is a singleton sub-record
   * shown inline, which is what the legacy one behaved as.
   */
  namedlink: "panel",
};

/**
 * The 46 live field codes in `tools/systemfields.js` — every code a v1 app can
 * carry, with the commented-out ones left out because they never reached a
 * record.
 *
 * They are also, character for character, 46 of the 56 kinds our plugins
 * register, which is why this importer has no translation table for fields at
 * all. That is a fact about today rather than a law, so `legacyImport.test.ts`
 * asserts it against the live registry: if a rename ever breaks the identity,
 * the test says which code lost its home rather than an importer silently
 * turning a customer's column into text.
 */
export const LEGACY_FIELD_KINDS = [
  "text",
  "email",
  "url",
  "tel",
  "textblock",
  "color",
  "parcel",
  "password",
  "identitext",
  "time",
  "timezone",
  "valueselect",
  "namedselect",
  "buttonselect",
  "dropdownselect",
  "richtext",
  "webcontent",
  "latlng",
  "latlngmap",
  "checkbox",
  "checkicon",
  "toggle",
  "number",
  "slider",
  "money",
  "order",
  "identicode",
  "indexselect",
  "rating",
  "voting",
  "cumulvote",
  "date",
  "datetime",
  "startend",
  "duration",
  "userselect",
  "objectselect",
  "tags",
  "categoriestags",
  "multinamedselect",
  "userstags",
  "multiselect",
  "file",
  "image",
  "audio",
  "video",
] as const;

/**
 * Legacy field codes whose values are numbers *here*.
 *
 * `identicode` is not one, though v1 stored it as a number: ours is a string
 * identifier, and once imported values met the plugin's validation (they did
 * not, at first) every v1 identicode would have been refused. It falls through
 * to the string rule below, which writes `12` as `"12"`.
 */
const NUMERIC_KINDS = new Set([
  "number",
  "slider",
  "money",
  "order",
  "indexselect",
  "rating",
  "voting",
  "cumulvote",
]);

const BOOLEAN_KINDS = new Set(["checkbox", "checkicon", "toggle"]);

/** Legacy codes holding a list of strings. */
const STRING_LIST_KINDS = new Set(["tags", "categoriestags", "multinamedselect"]);

/** Attachments. The bytes live elsewhere in the zip; see the report. */
const FILE_KINDS = new Set(["file", "image", "audio", "video"]);

/**
 * References to a legacy *user*, which is not a thing this deployment has.
 *
 * Legacy user ids name accounts in another database entirely. Carrying the
 * string across would produce a relation pointing at nobody, which reads to
 * everyone downstream as data corruption rather than as an import boundary.
 */
const USER_KINDS = new Set(["userselect", "userstags"]);

/** Codes storing a reference to another record — remapped with the entry ids. */
const RELATION_KINDS = new Set(["objectselect", "multiselect"]);

export function isLegacyTableKind(as: string | undefined): boolean {
  return as !== undefined && as in LEGACY_VIEW_KINDS;
}

/** Every table kind a v1 app can display as, and the view it becomes here. */
export const LEGACY_TABLE_KINDS = LEGACY_VIEW_KINDS;

/** Mongo's extended JSON survives some export paths; a Date may arrive wrapped. */
function unwrapDate(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object" && "$date" in value) {
    const inner = (value as { $date: unknown }).$date;
    if (typeof inner === "string") return inner;
    if (typeof inner === "number") return new Date(inner).toISOString();
  }
  return null;
}

/** A UTC instant, or null when the value is not a date at all (B35). */
function instant(value: unknown): string | null {
  const raw = unwrapDate(value);
  if (raw === null) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * One legacy value in the shape its kind expects here.
 *
 * `undefined` means "do not write this key", which is different from `null`:
 * an absent key is a field with no value, and that is what a legacy record's
 * missing key meant too.
 */
export function convertValue(kind: string, value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (NUMERIC_KINDS.has(kind)) {
    const number = typeof value === "number" ? value : Number(value);
    return Number.isFinite(number) ? number : undefined;
  }
  if (BOOLEAN_KINDS.has(kind)) return value === true || value === "true" || value === 1;
  if (kind === "date") {
    const iso = instant(value);
    // A calendar date, not an instant: legacy stored midnight in the server's
    // zone, so anything past the date part is noise rather than information.
    return iso ? iso.slice(0, 10) : undefined;
  }
  if (kind === "datetime") return instant(value) ?? undefined;
  if (kind === "startend") {
    if (!value || typeof value !== "object") return undefined;
    const span = value as { start?: unknown; end?: unknown; s?: unknown; e?: unknown };
    const start = instant(span.start ?? span.s);
    const end = instant(span.end ?? span.e);
    return start && end ? { start, end } : undefined;
  }
  if (kind === "duration") {
    const seconds = typeof value === "number" ? value : Number(value);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
  }
  if (kind === "latlng" || kind === "latlngmap") {
    if (!value || typeof value !== "object") return undefined;
    const point = value as { lat?: unknown; lng?: unknown };
    return typeof point.lat === "number" && typeof point.lng === "number"
      ? { lat: point.lat, lng: point.lng }
      : undefined;
  }
  if (STRING_LIST_KINDS.has(kind)) {
    if (!Array.isArray(value)) return undefined;
    const list = value.filter((item) => typeof item === "string" && item.length > 0);
    return list.length > 0 ? list : undefined;
  }
  if (kind === "multiselect") {
    if (!Array.isArray(value)) return undefined;
    const list = value.filter((item) => typeof item === "string");
    return list.length > 0 ? list : undefined;
  }
  if (kind === "objectselect") return typeof value === "string" ? value : undefined;
  if (kind === "url" && typeof value === "string") {
    // A v1 url field took whatever was typed, and `www.example.org` was the
    // common case; ours needs a scheme, and the plugin now gets a say. Same
    // rule as the url kind's own `deserialize`. A value that already *has* a
    // scheme is left exactly as it is — refusing `javascript:` is the
    // plugin's job, and prefixing it would launder it into a valid URL.
    const text = value.trim();
    if (text === "") return undefined;
    return /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  }
  // Everything else stores a string, including the select family: legacy kept
  // the stored value and the label apart, and the stored value is what a
  // record holds.
  if (typeof value === "string") return value.length > 0 ? value : undefined;
  return String(value);
}

/** The select kinds whose `config.options` entries are `"value | label"` lines. */
const NAMED_SELECT_KINDS = new Set(["namedselect", "multinamedselect"]);

/**
 * Legacy select options, in the form the target kind reads.
 *
 * Legacy always kept the stored value and the shown label in two parallel
 * arrays. Our named kinds keep both, in one `"value | label"` line; every other
 * select kind stores the value and shows it. So a labelled option survives on a
 * named kind and loses its label anywhere else — reported rather than assumed,
 * since a label that silently becomes the value looks like renamed data.
 */
function selectOptions(type: LegacyType, kind: string, skips: SkipTally): string[] | undefined {
  const values = Array.isArray(type.values) ? type.values.map(String) : [];
  if (values.length === 0) return undefined;
  const labels = Array.isArray(type.labels) ? type.labels.map(String) : [];
  if (labels.length === 0) return values;
  if (NAMED_SELECT_KINDS.has(kind))
    return values.map((value, index) => `${value} | ${labels[index] ?? value}`);
  // `indexselect` stores a position, so its options list IS the labels.
  if (kind === "indexselect") return labels;
  const relabelled = values.filter((value, index) => labels[index] && labels[index] !== value);
  if (relabelled.length > 0)
    skips.add(
      "option-labels",
      `option labels were dropped on "${type.name ?? "a field"}" — only the named-select kinds hold a label apart from the stored value`,
      relabelled.length,
    );
  return values;
}

/**
 * The config a legacy type carries, in our key names.
 *
 * `opts` is spread rather than nested because B30 flattened it: legacy's
 * `opts.blockH` is our `blockH`. A key nothing here reads is carried anyway —
 * config is an open bag, an unread key costs nothing, and dropping it would
 * lose the one record of what the maker had set.
 */
/** v1's `forceWidth` (1–12) as one of our three widths; null if unset or not a width. */
export function legacyWidth(forceWidth: unknown): "third" | "half" | "full" | null {
  const twelfths = typeof forceWidth === "number" ? forceWidth : Number.NaN;
  if (!Number.isInteger(twelfths) || twelfths < 1 || twelfths > 12) return null;
  if (twelfths <= 4) return "third";
  return twelfths <= 8 ? "half" : "full";
}

/**
 * A v1 field default as one of ours — or undefined, if it cannot be one.
 *
 * `defVal` was carried across untouched, which was right for text and numbers
 * and wrong for three kinds, each in a way that made *every* record created
 * without the field fail validation afterwards:
 *
 * - **Dates.** v1's "today", "yesterday" and "tomorrow" are words, resolved
 *   when a record is made. They are dynamic defaults here too
 *   (packages/plugin-sdk/src/dynamicDefaults.ts); on a field that holds a
 *   moment, "today" is spelled "now". A fixed date goes through the same
 *   conversion a stored value does.
 * - **Users.** "current" survives. A fixed user is an account in another
 *   database (see USER_KINDS) and is dropped like the values are.
 * - **Periods.** v1 offered the same three words and resolved them to half an
 *   hour starting now — and "today" was written onto a period field when it
 *   was made, so one made in the ordinary way arrives with it. They are
 *   dynamic defaults here since B104, spelled as a date & time's are. Until
 *   then this dropped them, and an imported period field lost its default.
 */
export function legacyDefault(kind: string, defVal: unknown): unknown {
  if (defVal === undefined || defVal === null || defVal === "") return undefined;
  if (kind === "date" || kind === "datetime") {
    if (defVal === "today") return kind === "datetime" ? "now" : "today";
    if (defVal === "yesterday" || defVal === "tomorrow") return defVal;
    return convertValue(kind, defVal);
  }
  if (USER_KINDS.has(kind)) return defVal === "current" ? "current" : undefined;
  if (kind === "startend") {
    if (defVal === "today") return "now";
    if (defVal === "yesterday" || defVal === "tomorrow") return defVal;
    return convertValue(kind, defVal);
  }
  return defVal;
}

export function convertConfig(
  type: LegacyType,
  kind: string,
  skips: SkipTally,
): Record<string, unknown> {
  const config: Record<string, unknown> = { ...(type.opts ?? {}) };
  if (type.desc) config.description = String(type.desc);
  if (type.help) config.help = String(type.help);
  if (type.unit) config.unit = String(type.unit);
  // A v1 field could be forced to a width in twelfths of the row. Ours is
  // full, half or a third (apps/web/src/fieldLayout.ts), so it is rounded to
  // the nearest of those rather than dropped: somebody laid that form out.
  const width = legacyWidth(type.forceWidth);
  if (width) config.width = width;
  if (type.req === true) config.required = true;
  if (type.unique === true) config.unique = true;
  if (type.ro === true) config.readOnly = true;
  const fallback = legacyDefault(kind, type.defVal);
  if (fallback !== undefined) config.defaultValue = fallback;
  else if (type.defVal !== undefined && type.defVal !== null && type.defVal !== "")
    skips.add("default-value", "a field's default could not be carried over and was dropped", 1);
  if (typeof type.pageSize === "number") config.pageSize = type.pageSize;
  if (Array.isArray(type.displ) && type.displ.length > 0) config.displayFields = [...type.displ];
  if (typeof type.displc === "string" && type.displc) config.displayColorField = type.displc;
  const options = selectOptions(type, kind, skips);
  if (options) {
    config.options = options;
    // Colours are keyed by the *stored* value here and positional there, so a
    // colours array shorter than the values simply describes fewer options
    // rather than shifting every colour by one.
    if (Array.isArray(type.colors) && type.colors.length > 0 && Array.isArray(type.values)) {
      const colors = Object.fromEntries(
        type.values
          .map((value, index) => [String(value), type.colors?.[index]] as const)
          .filter(([, color]) => typeof color === "string" && color)
          .map(([value, color]) => [value, String(color)]),
      );
      if (Object.keys(colors).length > 0) config.optionColors = colors;
    }
  }
  // The nine list/table chrome toggles B15 ported under their legacy names,
  // plus the popup-editor cascade. Copied verbatim because the names already
  // agree; anything false is left absent, which is what "off" looks like here.
  for (const key of LEGACY_CHROME_KEYS) {
    if (type[key] === true) config[key] = true;
  }
  if (typeof type.openScreen === "string") config.openScreen = type.openScreen;
  if (typeof type.popMode === "string") config.popMode = type.popMode;
  if (typeof type.popupWidth === "number") config.popupWidth = type.popupWidth;
  return config;
}

const LEGACY_CHROME_KEYS = [
  "noTitleMain",
  "noSearch",
  "noBulk",
  "noViewSwitch",
  "noColSelect",
  "noRsltCount",
  "noPageSize",
  "noImportBtn",
  "noExportBtn",
  "noTitleMenu",
  "noTitleForm",
  "noSaveBtn",
  "noPrintBtn",
  "noBtnLabel",
  "mvDelBtn",
  "noNavFoot",
  "noCreateFoot",
  "noCopyFoot",
  "noFootCopyright",
  "noBacklinkDisplay",
] as const;

/** Tally repeated skips into one line each, rather than one line per value. */
class SkipTally {
  private readonly counts = new Map<string, ImportSkip>();

  add(kind: string, detail: string, count = 1): void {
    const existing = this.counts.get(kind);
    if (existing) existing.count += count;
    else this.counts.set(kind, { kind, detail, count });
  }

  list(): ImportSkip[] {
    return [...this.counts.values()].sort((a, b) => b.count - a.count);
  }
}

const UNREADABLE = "values a field could not accept were left empty";

/**
 * The report, plus the values the field plugins refused at insert time.
 *
 * `convertValue` only knows a value's *shape*; whether a URL is `https:` or
 * `javascript:`, or a number sits inside a slider's range, is the plugin's
 * call, and the plugin can only be asked once the fields exist — in the
 * route, after the insert. Counted into the same line as the values
 * `convertValue` could not read, because to the person reading the report
 * they are the same thing: a field that came across empty.
 */
export function withRefusedValues(report: ImportReport, refused: number): ImportReport {
  if (refused === 0) return report;
  const tally = new SkipTally();
  for (const skip of report.skipped) tally.add(skip.kind, skip.detail, skip.count);
  tally.add("unreadable-values", UNREADABLE, refused);
  return { ...report, skipped: tally.list() };
}

/**
 * Turn a legacy export into a definition, its records, and an honest account
 * of what was left behind.
 *
 * Ids stay legacy ids: the caller remaps every id — type, entry and the
 * relation values pointing at them — in one pass, the way backup restore does,
 * so a value inside a config or a formula cannot be missed by a mapper that
 * only knew about the columns it expected.
 *
 * `records` is keyed by legacy type id, mirroring the zip's `data/<typeId>.json`
 * layout. A table with no file in the zip simply arrives empty, which is what a
 * structure-only export is.
 */
export function convertLegacyApp(
  legacy: LegacyExport,
  records: Record<string, LegacyRecord[]> = {},
): ConvertedApp {
  const skips = new SkipTally();
  const allTypes = legacy.types ?? [];
  const byId = new Map(allTypes.map((type) => [type._id, type]));

  // Parent links come from `sub`, which is ordered and lives on the parent —
  // `prts` is the same fact denormalised, and the two disagree in old data.
  const parentOf = new Map<string, string>();
  for (const type of allTypes) {
    for (const childId of type.sub ?? []) {
      if (byId.has(childId)) parentOf.set(childId, type._id);
    }
  }
  for (const type of allTypes) {
    if (parentOf.has(type._id)) continue;
    const chain = type.prts ?? [];
    const direct = chain[chain.length - 1];
    if (direct && byId.has(direct)) parentOf.set(type._id, direct);
  }

  const nodes: AppDefinition["types"] = [];
  const perspectives: Record<string, unknown>[] = [];
  const kindOf = new Map<string, string>();
  let tables = 0;
  let fields = 0;

  for (const type of allTypes) {
    const legacyKind = typeof type.as === "string" ? type.as : "";
    const isTable = isLegacyTableKind(legacyKind);
    const kind = isTable ? OBJECT_KIND : legacyKind;
    if (!isTable && !legacyKind) {
      skips.add("kindless-type", "a type with no field code was left out", 1);
      continue;
    }
    kindOf.set(type._id, isTable ? OBJECT_KIND : legacyKind);
    if (isTable) tables += 1;
    else fields += 1;
    nodes.push({
      id: type._id,
      parentId: parentOf.get(type._id) ?? null,
      kind,
      name: String(type.name ?? "").slice(0, 300) || "Untitled",
      config: convertConfig(type, kind, skips),
      sortOrder: typeof type.order === "number" ? type.order : 0,
    });
    // A legacy table's `as` was its display; ours lives on a perspective, and
    // a table that displayed as a table needs none.
    const viewKind = LEGACY_VIEW_KINDS[legacyKind];
    if (isTable && viewKind && viewKind !== "table") {
      perspectives.push({
        id: `${type._id}-view`,
        typeId: type._id,
        name: String(type.name ?? "View").slice(0, 200) || "View",
        viewKind,
        config: {},
        isDefault: true,
        isShared: true,
        sortOrder: 0,
      });
    }
  }

  const definition: AppDefinition = {
    version: 1,
    name: String(legacy.application?.name ?? "").slice(0, 200) || "Imported app",
    icon: null,
    labels: [],
    types: nodes,
    perspectives,
    dashboards: [],
    workflows: [],
    mainView: null,
    config: legacy.application?.desc
      ? { description: String(legacy.application.desc).slice(0, 2000) }
      : null,
  };

  const entries = convertRecords(records, byId, kindOf, skips);

  return {
    definition,
    entries,
    report: { tables, fields, records: entries.length, skipped: skips.list() },
  };
}

/**
 * Records, with the parent link turned around.
 *
 * Two passes, and the order matters: a child's `parentId` is only knowable
 * from its parent's row, so every row is built first and the links written
 * afterwards. Doing it in one pass would work only for an export whose tables
 * happened to be ordered parents-first, which is not something the format
 * promises.
 */
function convertRecords(
  records: Record<string, LegacyRecord[]>,
  byId: Map<string, LegacyType>,
  kindOf: Map<string, string>,
  skips: SkipTally,
): ConvertedEntry[] {
  const entries: ConvertedEntry[] = [];
  const parentAssignments = new Map<string, string>();

  for (const [typeId, rows] of Object.entries(records)) {
    if (!byId.has(typeId)) {
      skips.add(
        "unknown-table",
        "records for a table the structure does not describe",
        rows.length,
      );
      continue;
    }
    for (const row of rows) {
      if (typeof row?._id !== "string") {
        skips.add("idless-record", "a record with no id was left out", 1);
        continue;
      }
      const data: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(row)) {
        if (key.startsWith("_") || LEGACY_ROW_KEYS.has(key)) continue;
        const kind = kindOf.get(key);
        if (!kind) {
          skips.add("unknown-field", "values for a field the structure does not describe", 1);
          continue;
        }
        // A sub-table's value is the list of its records. That belongs on the
        // children as a parent link, not on the parent as a field value.
        if (kind === OBJECT_KIND) {
          for (const childId of Array.isArray(value) ? value : []) {
            if (typeof childId === "string") parentAssignments.set(childId, row._id);
          }
          continue;
        }
        if (FILE_KINDS.has(kind)) {
          skips.add(
            "file-values",
            "attachments were not carried — the structure and records came across, the stored files did not",
            1,
          );
          continue;
        }
        if (USER_KINDS.has(kind)) {
          skips.add(
            "user-references",
            "references to v1 user accounts were cleared — those accounts do not exist here",
            1,
          );
          continue;
        }
        const converted = convertValue(kind, value);
        if (converted !== undefined) data[key] = converted;
        else if (value !== null && value !== undefined && value !== "")
          skips.add("unreadable-values", UNREADABLE, 1);
      }
      const createdAt = instant(row.on) ?? new Date(0).toISOString();
      entries.push({
        id: row._id,
        typeId,
        parentId: null,
        data,
        createdAt,
        updatedAt: instant(row.mod) ?? createdAt,
      });
    }
  }

  const known = new Set(entries.map((entry) => entry.id));
  for (const entry of entries) {
    const parentId = parentAssignments.get(entry.id);
    if (parentId) entry.parentId = known.has(parentId) ? parentId : null;
  }
  // A sub-record whose parent never made it would otherwise become a top-level
  // record in a table nobody browses directly. Counted, not hidden.
  let orphans = 0;
  for (const [childId, parentId] of parentAssignments) {
    if (known.has(childId) && !known.has(parentId)) orphans += 1;
  }
  if (orphans > 0)
    skips.add(
      "orphan-subrecords",
      "sub-records whose parent record was not in the export",
      orphans,
    );

  // Relations can only be checked once every record is known, and they have to
  // be: an id the export does not contain stays a plain string through the
  // caller's remap, and then points at nothing for the rest of the app's life.
  // A structure-only export (no `data/`) drops every one of them, which is
  // exactly the case a person needs told before they start re-entering work.
  let dangling = 0;
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.data)) {
      const kind = kindOf.get(key);
      if (!kind || !RELATION_KINDS.has(kind)) continue;
      if (Array.isArray(value)) {
        const live = value.filter((id) => typeof id === "string" && known.has(id));
        dangling += value.length - live.length;
        if (live.length > 0) entry.data[key] = live;
        else delete entry.data[key];
      } else if (typeof value === "string" && !known.has(value)) {
        dangling += 1;
        delete entry.data[key];
      }
    }
  }
  if (dangling > 0)
    skips.add(
      "dangling-relations",
      "links to records that were not in the export were cleared",
      dangling,
    );
  return entries;
}

/** Legacy bookkeeping columns — every record carries them, none is a field. */
const LEGACY_ROW_KEYS = new Set([
  "orgId",
  "appId",
  "typeId",
  "on",
  "by",
  "mod",
  "modBy",
  "modby",
  "override",
  "defRights",
  "defRoleGroup",
  "roleGroups",
]);

/** What a `*.simitless.zip` holds, in the parts this reads. */
export interface ReadExport {
  structure: LegacyExport;
  records: Record<string, LegacyRecord[]>;
}

/**
 * Pull `structure.json` and `data/<typeId>.json` out of the archive.
 *
 * Entries are matched by their *tail* rather than their exact path: some zip
 * tools (and every "compress this folder" right-click) nest everything one
 * directory deeper, and refusing a person's own export because of a wrapper
 * folder would be a wrong answer to a question they cannot see.
 *
 * A bare `structure.json` is accepted too. Somebody who kept only the
 * structure — or who unzipped it to look — should not have to re-zip it to
 * get their schema back.
 */
export function readLegacyExport(bytes: Uint8Array): ReadExport | null {
  const text = new TextDecoder();
  if (bytes[0] === 0x7b) {
    // '{' — a naked structure.json rather than an archive.
    const structure = JSON.parse(text.decode(bytes)) as LegacyExport;
    return structure?.application ? { structure, records: Object.create(null) } : null;
  }
  const files = readZipEntries(bytes, (path) => entryRole(path) !== null, EXPORT_LIMITS);
  let structure: LegacyExport | null = null;
  // Keyed by file names from the upload — see `readZipEntries` on `__proto__`.
  const records: Record<string, LegacyRecord[]> = Object.create(null);
  for (const [path, content] of Object.entries(files)) {
    if (content.length === 0) continue;
    const role = entryRole(path);
    if (role === "structure") {
      structure = JSON.parse(text.decode(content)) as LegacyExport;
    } else if (role !== null) {
      const parsed = JSON.parse(text.decode(content)) as unknown;
      if (Array.isArray(parsed)) records[role.typeId] = parsed as LegacyRecord[];
    }
  }
  return structure?.application ? { structure, records } : null;
}

/** What an archive path is to this importer: the structure, one table's records, or nothing. */
function entryRole(path: string): "structure" | { typeId: string } | null {
  const name = path.split("/").filter(Boolean);
  const last = name[name.length - 1] ?? "";
  if (last === "structure.json") return "structure";
  if (name[name.length - 2] === "data" && last.endsWith(".json"))
    return { typeId: last.slice(0, -".json".length) };
  return null;
}

/**
 * How far the JSON in an export may expand.
 *
 * Only `structure.json` and `data/*.json` are inflated at all — attachments
 * under `files/` never are — so these bound *records*, not a person's files.
 * Every byte counted here is then decoded to a string and parsed whole, and
 * parsed JSON costs several times its text in heap, on the process every other
 * request shares. 256 MB of JSON is on the order of a million records, well
 * past any v1 app we know of; 128 MB for one file keeps a single table inside
 * that and under V8's longest string (~512 M characters), which a bigger file
 * could not be decoded into anyway. Both are refusals with a reason, not
 * truncations.
 */
export const EXPORT_LIMITS: ZipLimits = { perEntry: 128 * 1024 * 1024, total: 256 * 1024 * 1024 };
