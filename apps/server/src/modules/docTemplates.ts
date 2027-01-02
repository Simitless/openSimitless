import { dataSchema, OBJECT_KIND } from "@simitless/core";
import { sanitize as sanitizeRichtext } from "@simitless/field-richtext";
import type {
  DocumentRenderContext,
  FieldConfig,
  FieldValue,
  PluginRegistry,
} from "@simitless/plugin-sdk";
import { DOMImplementation, XMLSerializer } from "@xmldom/xmldom";
import { and, eq, sql } from "drizzle-orm";
import JsBarcode from "jsbarcode";
import sanitizeHtml from "sanitize-html";
import type { DataDb } from "../db/routing";
import { RELATION_KINDS, targetTypeIdOf } from "./entries/display";
import { entryTableFor } from "./entries/entryTable";
import { escapeHtml, safeUrl } from "./html";
import { type Reader, readAccessOfType } from "./entries/read";
import { fromStorage } from "./entries/storageEncoding";
import type { FieldRow } from "./entries/validate";
import { resolveScopeZone } from "./requestZone";

const { docTemplates, types } = dataSchema;

/**
 * Document templates (legacy transformmodels/renderModel): user-authored HTML
 * rendered per record — invoices, labels, letters. The tag syntax itself
 * ({{fieldId}}, {{#each:…}}) is a `DocumentRendererPlugin` (M44 Phase 2,
 * `@simitless/doc-templates`); what stays here is everything the syntax
 * needs but should never have to reimplement — loading the record, mapping
 * a field's kind to markup, resolving what a container names, and the
 * depth/row caps that keep a self-referencing template from recursing
 * forever. `renderDocTemplate` below builds that as a `DocumentRenderContext`
 * and hands it to whichever renderer is registered.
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
  // sanitize-html prints a warning on every boot for `style` being in
  // `allowedTags`, and asks to be answered rather than ignored. The answer:
  // a print layout is the whole point of this feature — `@media print`, page
  // breaks, column widths — and none of it can be said in the inline `style`
  // attribute alone. What the warning is really about is CSS that executes
  // (IE's `expression()`), which no browser this platform supports has.
  //
  // What stays true, and is the reason this is an acknowledgement rather than
  // a shrug: a template is authored HTML, written by a member with config
  // rights and read by anybody who can read the records. Such an author can
  // already point an `<img>` at their own server, so `<style>` adds no channel
  // that was not already open by design. Scripts and event handlers are still
  // stripped, which is the line that matters.
  allowVulnerableTags: true,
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

/** HTML for one field value; escaped unless the kind produces trusted markup. */
export function valueHtml(
  field: FieldRow,
  value: unknown,
  registry: PluginRegistry,
  /** The workspace's: a document is text the server writes (B110, #393). */
  zone: string,
): string {
  if (value === undefined || value === null) return "";
  switch (field.kind) {
    case "barcode":
    case "identicode": {
      // Legacy renderModel embedded a scannable barcode for these kinds.
      const text = typeof value === "string" ? value : String(value);
      return barcodeSvg(text) ?? escapeHtml(text);
    }
    case "richtext":
      // Sanitised on write by the field plugin — and again here, because a
      // printed document is HTML the server writes itself, and "every write
      // went through the plugin" was once untrue (the v1 importer skipped it).
      return typeof value === "string" ? sanitizeRichtext(value) : "";
    case "color":
      return typeof value === "string"
        ? `<span style="display:inline-block;width:14px;height:14px;border:1px solid #ccc;background:${escapeHtml(value)}"></span> ${escapeHtml(value)}`
        : "";
    // `escapeHtml` keeps a URL inside its attribute; it does nothing about
    // what the URL *is*. `safeUrl` is the other half: a `javascript:` link
    // that reached the store (the field plugins refuse one, but not every
    // insert path always asked them) is printed as text rather than as a link.
    case "image": {
      const meta = value as { url?: string; name?: string };
      const src = typeof meta.url === "string" ? safeUrl(meta.url) : null;
      return src
        ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(meta.name ?? "")}" style="max-width:100%">`
        : "";
    }
    case "file":
    case "audio":
    case "video": {
      const meta = value as { url?: string; name?: string };
      if (typeof meta.url !== "string") return "";
      const href = safeUrl(meta.url);
      return href
        ? `<a href="${escapeHtml(href)}">${escapeHtml(meta.name ?? meta.url)}</a>`
        : escapeHtml(meta.name ?? meta.url);
    }
    case "url": {
      if (typeof value !== "string") return "";
      const href = safeUrl(value);
      return href ? `<a href="${escapeHtml(href)}">${escapeHtml(value)}</a>` : escapeHtml(value);
    }
    case "checkbox":
    case "toggle":
    case "checkicon":
      return value === true ? "☑" : "☐";
    default: {
      const plugin = registry.getFieldType(field.kind);
      if (plugin?.toHtml)
        return sanitizeTemplateBody(
          plugin.toHtml(value as FieldValue, (field.config ?? {}) as FieldConfig, { zone }),
        );
      const text =
        plugin?.toText?.(value, (field.config ?? {}) as never, { zone }) ?? String(value);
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
 * Render one template against one entry, through whichever
 * `DocumentRendererPlugin` is registered.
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
  reader: Reader,
  depth = 0,
): Promise<string> {
  if (depth > MAX_DEPTH) return "<!-- max template depth -->";
  const renderer = registry.documentRenderer();
  if (!renderer) return "<!-- no document renderer installed -->";

  /**
   * The reader's access to *this* level's table.
   *
   * A rendered document is the most direct read there is — every field of a
   * record, laid out for printing — and it had none of the three controls,
   * so a field ACL, a per-type ACL and row-level security all stopped at the
   * print button. Resolved per level because the recursion reaches a new
   * table at each one: permission to print an invoice is not permission to
   * read its line items.
   */
  const access = await readAccessOfType(db, workspaceId, typeId, reader);
  if (access.denied) return "<!-- not permitted -->";
  const fields = access.fields;

  const entryTable = entryTableFor(typeId);
  const [entry] = await db
    .select()
    .from(entryTable)
    .where(
      and(
        eq(entryTable.workspaceId, workspaceId),
        eq(entryTable.id, entryId),
        ...access.rowConditions,
      ),
    )
    .limit(1);
  if (!entry) return "<!-- record not found -->";
  const data = access.scrub(fromStorage(fields, entry.data));

  const zone = await resolveScopeZone(workspaceId);
  const context: DocumentRenderContext = {
    fieldHtml: (fieldId) => {
      const field = fields.find((candidate) => candidate.id === fieldId);
      return field ? valueHtml(field, data[field.id], registry, zone) : undefined;
    },
    renderEach: async (containerId, templateId) => {
      const [subTemplate] = await db
        .select({
          id: docTemplates.id,
          typeId: docTemplates.typeId,
          name: docTemplates.name,
          body: docTemplates.body,
        })
        .from(docTemplates)
        .where(and(eq(docTemplates.workspaceId, workspaceId), eq(docTemplates.id, templateId)))
        .limit(1);
      if (!subTemplate) return "<!-- template not found -->";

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
        // No row filter here: the recursive call resolves the child table's
        // own access and drops what this reader may not see, so a listing of
        // ids that render to nothing is the honest result rather than a
        // second, drifting copy of the rule.
        const children = await db
          .select({ id: childTable.id })
          .from(childTable)
          .where(and(eq(childTable.workspaceId, workspaceId), eq(childTable.parentId, entryId)))
          .orderBy(sql`created_at`)
          .limit(MAX_CHILD_ROWS);
        relatedIds = children.map((child) => child.id);
      }
      if (!relatedTypeId) return "";
      const parts: string[] = [];
      for (const relatedId of relatedIds.slice(0, MAX_CHILD_ROWS)) {
        parts.push(
          await renderDocTemplate(
            db,
            registry,
            workspaceId,
            subTemplate,
            relatedTypeId,
            relatedId,
            reader,
            depth + 1,
          ),
        );
      }
      return parts.join("");
    },
  };

  return renderer.render(template.body, context);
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
