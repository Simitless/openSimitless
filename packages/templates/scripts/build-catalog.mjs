/**
 * M21 ETL — transform the legacy "model" applications (exported from the
 * MongoDB dump) into open-source template definitions in the new
 * `.simitless.json` format (definitionSchema v1).
 *
 * Usage:  node build-catalog.mjs <models-export.json> <out-dir>
 *
 * The export is produced by (mongosh):
 *   { apps: [ applications where model:true ], types: [ their types ] }
 *
 * Only the SCHEMA is migrated (tables + fields). Legacy per-record data,
 * S3-hosted icons, computed-field formulas (legacy syntax) and saved views are
 * intentionally dropped/simplified — a template is a starting point, and the
 * catalog ships in the open AGPL repo, so it must carry no customer data or
 * brand assets. Everything dropped is reported.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [, , exportPath, outDir] = process.argv;
if (!exportPath || !outDir) {
  console.error("usage: node build-catalog.mjs <models-export.json> <out-dir>");
  process.exit(1);
}

// --- legacy field-code → new plugin kind -----------------------------------
const KIND = {
  text: "text",
  textblock: "textblock",
  number: "number",
  email: "email",
  url: "url",
  tel: "text",
  password: "text",
  checkbox: "checkbox",
  toggle: "toggle",
  checkicon: "checkicon",
  date: "date",
  datetime: "datetime",
  time: "time",
  startend: "startend",
  duration: "duration",
  timezone: "timezone",
  money: "money",
  color: "color",
  slider: "slider",
  rating: "rating",
  tags: "tags",
  categoriestags: "categoriestags",
  valueselect: "valueselect",
  dropdownselect: "dropdownselect",
  buttonselect: "buttonselect",
  namedselect: "namedselect",
  multinamedselect: "multinamedselect",
  indexselect: "indexselect",
  multiselect: "multiselect",
  objectselect: "objectselect",
  userselect: "userselect",
  userstags: "userstags",
  image: "image",
  file: "file",
  audio: "audio",
  video: "video",
  richtext: "richtext",
  webcontent: "webcontent",
  namedlink: "namedlink",
  identicode: "identicode",
  identitext: "identitext",
  order: "order",
  voting: "voting",
  cumulvote: "cumulvote",
  latlng: "latlng",
  latlngmap: "latlngmap",
};
// Legacy codes that are saved VIEWS / layout blocks, not fields — skipped.
const VIEW_CODES = new Set([
  "agenda",
  "calendar",
  "cards",
  "cardgallery",
  "cardssm",
  "checklist",
  "folder",
  "gallery",
  "indexlist",
  "kanbanlist",
  "map",
  "minicardgallery",
  "orderlist",
  "tableh",
  "tree",
  "bulletlist",
  "audiolist",
  "videolist",
  "discussion",
  "panel",
  "parcel",
  "fullcontent",
]);
const APP_VIEW_KINDS = new Set([
  "lists",
  "sun",
  "mobile",
  "data",
  "type",
  "dash",
  "puzzle",
  "tab",
  "accordion",
  "buttons",
]);

const ICON_RULES = [
  [/contact|crm|client|customer|lead|prospect|pr /i, "👥"],
  [/invent|stock|warehouse|asset|equipment|product/i, "📦"],
  [/project|task|todo|sprint|kanban|issue|bug/i, "📋"],
  [/event|conference|booking|reservation|schedul/i, "📅"],
  [/book|librar|read|catalog|collection/i, "📚"],
  [/recipe|food|meal|menu|restaurant|kitchen/i, "🍽️"],
  [/budget|account|finance|money|expense|invoice|billing/i, "💰"],
  [/health|patient|medical|clinic|fitness|workout/i, "🩺"],
  [/estate|property|rental|apartment|house|building/i, "🏠"],
  [/vehicle|car|fleet|garage|transport/i, "🚗"],
  [/plant|garden|farm|crop|seed/i, "🌱"],
  [/music|song|album|band|instrument/i, "🎵"],
  [/travel|trip|itinerary|flight|hotel/i, "✈️"],
  [/school|course|student|class|education|learn/i, "🎓"],
  [/recruit|hr|employee|staff|hiring|candidate/i, "🧑‍💼"],
];
function pickIcon(text) {
  for (const [re, emoji] of ICON_RULES) if (re.test(text)) return emoji;
  return "🗂️";
}

function slugify(s) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "template"
  );
}

const data = JSON.parse(readFileSync(exportPath, "utf8"));
const typeById = new Map(data.types.map((t) => [t._id, t]));

/** Prefer English content, fall back to the app's own language then raw field. */
function pickText(node, key, appLang) {
  return (
    node.i18n?.en?.[key] ??
    (key === "name" ? node.name : undefined) ??
    node.i18n?.[appLang]?.[key] ??
    node[key] ??
    null
  );
}

mkdirSync(outDir, { recursive: true });

const manifest = [];
const report = [];
const skippedCodes = {};
let droppedFormulas = 0;

for (const app of data.apps) {
  const appLang = app.lang || "en";
  const name = (pickText(app, "name", appLang) || "").trim();
  const description = (pickText(app, "desc", appLang) || "").trim();
  const englishOnly = !!app.i18n?.en?.name || app.lang === "en";

  const types = [];
  const perTemplateSkipped = new Set();
  let fieldCount = 0;
  let tableCount = 0;

  function walk(typeId, parentId, order) {
    const t = typeById.get(typeId);
    if (!t) return;
    const hasChildren = Array.isArray(t.sub);
    // `panel`/`parcel`/`fullcontent` are layout groups, not sub-tables: flatten
    // their children up into the parent table (the new model has no section
    // concept — nesting means a real sub-table).
    if (hasChildren && (t.as === "panel" || t.as === "parcel" || t.as === "fullcontent")) {
      (t.sub || []).forEach((childId, i) => {
        walk(childId, parentId, order + i);
      });
      return;
    }
    // Any container (has a `sub` array) is a table — even when legacy typed it
    // as a default view (checklist, kanbanlist, gallery, calendar, folder…).
    if (t.as === "table" || hasChildren) {
      tableCount++;
      types.push({
        id: t._id,
        parentId,
        kind: "object",
        name: (pickText(t, "name", appLang) || "Table").slice(0, 300),
        config: t.pageSize ? { pageSize: Number(t.pageSize) || undefined } : {},
        sortOrder: order,
      });
      (t.sub || []).forEach((childId, i) => {
        walk(childId, t._id, i);
      });
      return;
    }
    const kind = KIND[t.as];
    if (!kind) {
      if (!VIEW_CODES.has(t.as)) {
        skippedCodes[t.as] = (skippedCodes[t.as] || 0) + 1;
        perTemplateSkipped.add(t.as);
      }
      return; // saved view / layout / unknown — not a field
    }
    const config = {};
    if (t.req === true) config.required = true;
    if (t.unit) config.unit = String(t.unit);
    if (t.defVal != null && t.defVal !== "") config.defaultValue = t.defVal;
    // relation target (remapped on import if it points inside this template)
    if ((t.as === "objectselect" || t.as === "multiselect") && t.link) {
      config.targetTypeId = t.link;
    }
    // select options
    if (Array.isArray(t.values) && t.values.length) {
      if ((t.as === "namedselect" || t.as === "multinamedselect") && Array.isArray(t.labels)) {
        config.options = t.values.map((v, i) =>
          t.labels[i] ? `${v} | ${t.labels[i]}` : String(v),
        );
      } else {
        config.options = t.values.map(String);
      }
    }
    if (t.formula || t.calc) droppedFormulas++; // legacy formula syntax not ported
    types.push({
      id: t._id,
      parentId,
      kind,
      name: (pickText(t, "name", appLang) || "Field").slice(0, 300),
      config,
      sortOrder: order,
    });
    fieldCount++;
  }

  (app.datatypes || []).forEach((tid, i) => {
    walk(tid, null, i);
  });

  // Screen: must have a name, at least one table and at least one field.
  if (!name || tableCount === 0 || fieldCount === 0) {
    report.push({
      urlid: app.urlid,
      name,
      status: "SKIPPED",
      reason: !name ? "no name" : tableCount === 0 ? "no tables" : "no fields",
    });
    continue;
  }

  const viewCode = app.view?.code;
  const mainView = { kind: APP_VIEW_KINDS.has(viewCode) ? viewCode : "lists", config: {} };
  const icon = pickIcon(`${name} ${description}`);
  const slug = slugify(app.urlid?.replace(/^templates-/, "") || name);

  const definition = {
    version: 1,
    name: name.slice(0, 200),
    icon,
    types,
    perspectives: [],
    dashboards: [],
    workflows: [],
    mainView,
    config: description ? { description: description.slice(0, 2000) } : null,
  };

  writeFileSync(join(outDir, `${slug}.simitless.json`), JSON.stringify(definition, null, 2));
  manifest.push({
    slug,
    name: definition.name,
    description,
    icon,
    tables: tableCount,
    fields: fieldCount,
    view: mainView.kind,
    english: englishOnly,
  });
  report.push({
    urlid: app.urlid,
    name,
    status: "OK",
    tables: tableCount,
    fields: fieldCount,
    english: englishOnly,
    skipped: [...perTemplateSkipped],
  });
}

manifest.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(join(outDir, "index.json"), JSON.stringify(manifest, null, 2));

// --- report ----------------------------------------------------------------
const ok = report.filter((r) => r.status === "OK");
const skipped = report.filter((r) => r.status === "SKIPPED");
console.log("\n=== M21 template ETL ===");
console.log(`input model apps : ${data.apps.length}`);
console.log(`emitted templates: ${ok.length}`);
console.log(
  `skipped apps     : ${skipped.length}  ${skipped.map((s) => `${s.name || s.urlid}(${s.reason})`).join(", ")}`,
);
console.log(`non-English      : ${ok.filter((r) => !r.english).length}`);
console.log(`dropped formulas : ${droppedFormulas}`);
console.log(`skipped field/view codes (non-view unknowns): ${JSON.stringify(skippedCodes)}`);
console.log(
  `total tables/fields: ${ok.reduce((s, r) => s + r.tables, 0)} / ${ok.reduce((s, r) => s + r.fields, 0)}`,
);
