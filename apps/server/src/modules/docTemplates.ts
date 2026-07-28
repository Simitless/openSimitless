import { dataSchema, OBJECT_KIND } from "@simitless/core";
import { ENTITY_ID_PATTERN, type PluginRegistry } from "@simitless/plugin-sdk";
import { DOMImplementation, XMLSerializer } from "@xmldom/xmldom";
import { and, eq, sql } from "drizzle-orm";
import JsBarcode from "jsbarcode";
import sanitizeHtml from "sanitize-html";
import type { DataDb } from "../db/routing";
import { RELATION_KINDS, targetTypeIdOf } from "./entries/display";
import { entryTableFor } from "./entries/entryTable";
import { fromStorage } from "./entries/storageEncoding";
import type { FieldRow } from "./entries/validate";

const { docTemplates, types } = dataSchema;

// Placeholder tags carry entity ids; the id shape comes from the one shared
// definition (docs/IDS.md) rather than a local regex.
const FIELD_TAG_RE = new RegExp(`\\{\\{(${ENTITY_ID_PATTERN})\\}\\}`, "g");
const EACH_TAG_RE = new RegExp(
  `\\{\\{#each:(${ENTITY_ID_PATTERN}):(${ENTITY_ID_PATTERN})\\}\\}`,
  "g",
);

/**
 * Document templates (legacy transformmodels/renderModel): user-authored HTML
 * with placeholder tags, rendered per record — invoices, labels, letters.
 *
 * Tags:
 *   {{fieldId}}                 — the field's value (HTML-aware per kind)
 *   {{#each:containerId:templateId}}
 *                               — render templateId for every related record:
 *                                 containerId is a sub-table (child records)
 *                                 or a relation field (referenced records)
 *
 * Bodies are sanitized on save (layout tags + inline styles allowed, no
 * scripts); field values are escaped unless the kind emits trusted HTML.
 */

const TEMPLATE_SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat([
    "img",
    "h1",
    "h2",
    "style",
    "section",
    "header",
    "footer",
    "figure",
    "figcaption",
  ]),
  allowedAttributes: {
    "*": ["style", "class", "width", "height", "align"],
    a: ["href", "name", "target"],
    img: ["src", "alt", "width", "height"],
    td: ["colspan", "rowspan", "style", "class"],
    th: ["colspan", "rowspan", "style", "class"],
  },
  allowedSchemes: ["http", "https", "data"],
};

export function sanitizeTemplateBody(body: string): string {
  return sanitizeHtml(body, TEMPLATE_SANITIZE);
}

/** CODE128 barcode as inline SVG (legacy genBarcodeImage), or null on failure. */
export function barcodeSvg(value: string): string | null {
  try {
    const document = new DOMImplementation().createDocument(
      "http://www.w3.org/1999/xhtml",
      "html",
      null,
    );
    const svgNode = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(svgNode as never, value, {
      xmlDocument: document,
      format: "CODE128",
      displayValue: true,
      height: 40,
      margin: 4,
    } as never);
    return new XMLSerializer().serializeToString(svgNode as never);
  } catch {
    return null;
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** HTML for one field value; escaped unless the kind produces trusted markup. */
function valueHtml(field: FieldRow, value: unknown, registry: PluginRegistry): string {
  if (value === undefined || value === null) return "";
  switch (field.kind) {
    case "barcode":
    case "identicode": {
      // Legacy renderModel embedded a scannable barcode for these kinds.
      const text = typeof value === "string" ? value : String(value);
      return barcodeSvg(text) ?? escapeHtml(text);
    }
    case "richtext":
      // Sanitized on write by the field plugin.
      return typeof value === "string" ? value : "";
    case "color":
      return typeof value === "string"
        ? `<span style="display:inline-block;width:14px;height:14px;border:1px solid #ccc;background:${escapeHtml(value)}"></span> ${escapeHtml(value)}`
        : "";
    case "image": {
      const meta = value as { url?: string; name?: string };
      return typeof meta.url === "string"
        ? `<img src="${escapeHtml(meta.url)}" alt="${escapeHtml(meta.name ?? "")}" style="max-width:100%">`
        : "";
    }
    case "file":
    case "audio":
    case "video": {
      const meta = value as { url?: string; name?: string };
      return typeof meta.url === "string"
        ? `<a href="${escapeHtml(meta.url)}">${escapeHtml(meta.name ?? meta.url)}</a>`
        : "";
    }
    case "url":
      return typeof value === "string"
        ? `<a href="${escapeHtml(value)}">${escapeHtml(value)}</a>`
        : "";
    case "checkbox":
    case "toggle":
    case "checkicon":
      return value === true ? "☑" : "☐";
    default: {
      const plugin = registry.getFieldType(field.kind);
      const text = plugin?.toText?.(value, (field.config ?? {}) as never) ?? String(value);
      return escapeHtml(text);
    }
  }
}

const MAX_DEPTH = 3;
const MAX_CHILD_ROWS = 200;

export interface DocTemplateRow {
  id: string;
  typeId: string;
  name: string;
  body: string;
}

/**
 * Render one template against one entry, resolving nested {{#each}} blocks.
 *
 * `typeId` is the record's table, passed rather than looked up: a template
 * belongs to a table (`doc_templates.type_id`), and each `{{#each}}` names
 * either a sub-table (the container id IS the child type) or a relation field
 * (whose config names its target). So the type is known at every level of the
 * recursion, and the row is read from exactly one table.
 */
export async function renderDocTemplate(
  db: DataDb,
  registry: PluginRegistry,
  workspaceId: string,
  template: DocTemplateRow,
  typeId: string,
  entryId: string,
  depth = 0,
): Promise<string> {
  if (depth > MAX_DEPTH) return "<!-- max template depth -->";
  const entryTable = entryTableFor(typeId);
  const [entry] = await db
    .select()
    .from(entryTable)
    .where(and(eq(entryTable.workspaceId, workspaceId), eq(entryTable.id, entryId)))
    .limit(1);
  if (!entry) return "<!-- record not found -->";
  const fields = (await db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
  const data = fromStorage(fields, entry.data);

  // Nested blocks first (their bodies may themselves contain field tags).
  let html = template.body;
  const eachTags = [...html.matchAll(EACH_TAG_RE)];
  for (const match of eachTags) {
    const [tag, containerId, subTemplateId] = match as unknown as [string, string, string];
    const [subTemplate] = await db
      .select({
        id: docTemplates.id,
        typeId: docTemplates.typeId,
        name: docTemplates.name,
        body: docTemplates.body,
      })
      .from(docTemplates)
      .where(and(eq(docTemplates.workspaceId, workspaceId), eq(docTemplates.id, subTemplateId)))
      .limit(1);
    if (!subTemplate) {
      html = html.replaceAll(tag, "<!-- template not found -->");
      continue;
    }
    // Container: a nested sub-table (children) or a relation field (refs).
    // Either way it names the table the related records live in — the child
    // type is the container id itself; a relation's is in its config.
    const relationField = fields.find(
      (field) => field.id === containerId && RELATION_KINDS.has(field.kind),
    );
    let relatedTypeId: string | null = null;
    let relatedIds: string[] = [];
    if (relationField) {
      relatedTypeId = targetTypeIdOf(relationField);
      const value = data[relationField.id];
      relatedIds = (Array.isArray(value) ? value : [value]).filter(
        (id): id is string => typeof id === "string",
      );
    } else {
      relatedTypeId = containerId;
      const childTable = entryTableFor(containerId);
      const children = await db
        .select({ id: childTable.id })
        .from(childTable)
        .where(and(eq(childTable.workspaceId, workspaceId), eq(childTable.parentId, entryId)))
        .orderBy(sql`created_at`)
        .limit(MAX_CHILD_ROWS);
      relatedIds = children.map((child) => child.id);
    }
    const parts: string[] = [];
    if (relatedTypeId) {
      for (const relatedId of relatedIds.slice(0, MAX_CHILD_ROWS)) {
        parts.push(
          await renderDocTemplate(
            db,
            registry,
            workspaceId,
            subTemplate,
            relatedTypeId,
            relatedId,
            depth + 1,
          ),
        );
      }
    }
    html = html.replaceAll(tag, parts.join(""));
  }

  // Field tags.
  html = html.replaceAll(FIELD_TAG_RE, (tag, fieldId: string) => {
    const field = fields.find((candidate) => candidate.id === fieldId);
    return field ? valueHtml(field, data[field.id], registry) : tag;
  });
  return html;
}

/** Resolve which containers a template's table offers (for the editor UI). */
export async function templateContainers(
  db: DataDb,
  workspaceId: string,
  typeId: string,
): Promise<{ id: string; name: string; kind: string }[]> {
  const nodes = await db
    .select({ id: types.id, name: types.name, kind: types.kind, parentId: types.parentId })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
  return nodes
    .filter((node) => node.kind === OBJECT_KIND || RELATION_KINDS.has(node.kind))
    .map(({ id, name, kind }) => ({ id, name, kind }));
}

/** Labels for template pickers. */
export async function docTemplatesOf(
  db: DataDb,
  workspaceId: string,
  appId: string,
  typeId?: string,
): Promise<DocTemplateRow[]> {
  const conditions = [eq(docTemplates.workspaceId, workspaceId), eq(docTemplates.appId, appId)];
  if (typeId) conditions.push(eq(docTemplates.typeId, typeId));
  return db
    .select({
      id: docTemplates.id,
      typeId: docTemplates.typeId,
      name: docTemplates.name,
      body: docTemplates.body,
    })
    .from(docTemplates)
    .where(and(...conditions));
}
