import { OBJECT_KIND } from "@simitless/core";

/**
 * M32 — turn a template's portable definition into a preview a public page
 * can render: what tables it holds, which fields are on each, and what the
 * app ships with (views, dashboards, automations).
 *
 * The demo is a faithful rendering of the structure rather than a data
 * sandbox: real table names, real field names and kinds — what the visitor
 * actually gets when they instantiate it. Example records, which few templates
 * have (B175), are counted and not shown.
 */

// Bounds: a hand-edited (or future) definition must not turn one public
// request into a megabyte of JSON.
const MAX_TABLES = 40;
const MAX_FIELDS_PER_TABLE = 60;

export interface PreviewField {
  name: string;
  kind: string;
  required: boolean;
}

export interface PreviewTable {
  name: string;
  fields: PreviewField[];
  /** Nested tables (legacy sub-tables): named, with their field counts. */
  subTables: { name: string; fieldCount: number }[];
}

export interface TemplatePreview {
  name: string;
  icon: string | null;
  description: string | null;
  tables: PreviewTable[];
  /** View kinds the template ships with (perspectives + its home view). */
  views: string[];
  counts: {
    tables: number;
    fields: number;
    perspectives: number;
    dashboards: number;
    workflows: number;
    records: number;
  };
}

interface DefinitionNode {
  id?: unknown;
  parentId?: unknown;
  kind?: unknown;
  name?: unknown;
  config?: unknown;
  sortOrder?: unknown;
}

const str = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;
const num = (value: unknown): number => (typeof value === "number" ? value : 0);

/**
 * Shape a definition for the demo page. Defensive by construction: the input
 * is public catalog content read off disk, so anything unexpected degrades to
 * an empty section rather than throwing on a public route.
 */
export function templatePreview(definition: unknown): TemplatePreview {
  const raw = (definition ?? {}) as {
    name?: unknown;
    icon?: unknown;
    types?: unknown;
    perspectives?: unknown;
    dashboards?: unknown;
    workflows?: unknown;
    entries?: unknown;
    mainView?: unknown;
    config?: unknown;
  };
  const nodes: DefinitionNode[] = Array.isArray(raw.types) ? (raw.types as DefinitionNode[]) : [];
  const perspectives = Array.isArray(raw.perspectives) ? raw.perspectives : [];
  const dashboards = Array.isArray(raw.dashboards) ? raw.dashboards : [];
  const workflows = Array.isArray(raw.workflows) ? raw.workflows : [];

  const bySortOrder = (a: DefinitionNode, b: DefinitionNode) => num(a.sortOrder) - num(b.sortOrder);
  const childrenOf = (parentId: unknown) =>
    nodes.filter((node) => node.parentId === parentId).sort(bySortOrder);

  const isTable = (node: DefinitionNode) => node.kind === OBJECT_KIND;
  const rootTables = nodes.filter((node) => isTable(node) && node.parentId === null);

  const tables: PreviewTable[] = rootTables
    .sort(bySortOrder)
    .slice(0, MAX_TABLES)
    .map((table) => {
      const children = childrenOf(table.id);
      return {
        name: str(table.name, "Untitled"),
        fields: children
          .filter((child) => !isTable(child))
          .slice(0, MAX_FIELDS_PER_TABLE)
          .map((field) => ({
            name: str(field.name, "Untitled"),
            kind: str(field.kind, "text"),
            required: (field.config as { required?: unknown } | null)?.required === true,
          })),
        subTables: children.filter(isTable).map((sub) => ({
          name: str(sub.name, "Untitled"),
          fieldCount: childrenOf(sub.id).filter((child) => !isTable(child)).length,
        })),
      };
    });

  // View kinds on offer: every perspective's, plus the app's home view when it
  // names a real one ("type" is the plain table landing).
  const viewKinds = new Set<string>();
  for (const perspective of perspectives) {
    const kind = str((perspective as { viewKind?: unknown }).viewKind);
    if (kind) viewKinds.add(kind);
  }
  const mainViewKind = str((raw.mainView as { kind?: unknown } | null)?.kind);
  if (mainViewKind && mainViewKind !== "type" && mainViewKind !== "lists")
    viewKinds.add(mainViewKind);

  const description = str((raw.config as { description?: unknown } | null)?.description) || null;

  return {
    name: str(raw.name, "Template"),
    icon: str(raw.icon) || null,
    description,
    tables,
    views: [...viewKinds].sort(),
    counts: {
      tables: nodes.filter(isTable).length,
      fields: nodes.filter((node) => !isTable(node)).length,
      perspectives: perspectives.length,
      dashboards: dashboards.length,
      workflows: workflows.length,
      records: Array.isArray(raw.entries) ? raw.entries.length : 0,
    },
  };
}

/** One-line summary for meta descriptions and social cards. */
export function previewSummary(preview: TemplatePreview): string {
  if (preview.description) return preview.description;
  const names = preview.tables.map((table) => table.name).slice(0, 4);
  const tail = preview.counts.tables > names.length ? ", …" : "";
  return names.length > 0
    ? `A ready-made Simitless app: ${names.join(", ")}${tail} — ${preview.counts.fields} fields, no code required.`
    : "A ready-made Simitless application template.";
}
