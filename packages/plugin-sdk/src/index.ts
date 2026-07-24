/**
 * @simitless/plugin-sdk — the stable, MIT-licensed contract between the
 * Simitless platform and addons.
 *
 * An addon is an npm package whose default export is `definePlugin({...})`.
 * The platform registers it in a PluginRegistry at boot (server) and at
 * bundle time (web client). Built-in field types go through this exact same
 * API — if the core team can't build the text field with it, nobody can
 * build addons with it.
 */

/** A field value as stored in an entry's JSONB `data` column, keyed by field id. */
export type FieldValue = unknown;

/**
 * Per-field configuration authored by the user when designing their schema
 * (required, min/max, options list, …). Plugins define what they understand;
 * unknown keys must be ignored.
 */
export interface FieldConfig {
  required?: boolean;
  [key: string]: unknown;
}

export type ValidationResult = { ok: true } | { ok: false; message: string };

/**
 * Cross-entry data available to computed fields (resolved by the host
 * before the compute pass): the parent record's data and, per relation
 * field id, the referenced record(s)' data.
 */
export interface ComputeContext {
  parent?: Record<string, FieldValue>;
  refs?: Record<string, Record<string, FieldValue> | Record<string, FieldValue>[]>;
  /** Reverse references: records pointing at this entry, keyed by their relation field id. */
  backlinks?: Record<string, Record<string, FieldValue>[]>;
}

export const valid: ValidationResult = { ok: true };
export function invalid(message: string): ValidationResult {
  return { ok: false, message };
}

/** Filter operators a field type can support in views and queries. */
export type FilterOperator =
  | "eq"
  | "neq"
  | "contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "empty"
  | "notEmpty";

/**
 * A field type: the primary extension point of the platform.
 * Server-safe by design — UI components (input widget, cell renderer,
 * stats panel) are contributed separately via the web plugin entry so the
 * server never imports client code.
 */
export interface FieldTypePlugin {
  /** Unique kind across the registry, e.g. "text", "number", "gps". */
  kind: string;
  /** Human-readable name shown in the schema designer. */
  name: string;
  /** Validate a stored value against the field's config. */
  validate(value: FieldValue, config: FieldConfig): ValidationResult;
  /** Convert a raw imported value (CSV cell, API payload) into the stored representation. */
  deserialize?(raw: unknown, config: FieldConfig): FieldValue;
  /**
   * Rewrite a value before validation and storage on every write — e.g.
   * sanitize HTML, trim, clamp. Must be idempotent.
   */
  normalize?(value: FieldValue, config: FieldConfig): FieldValue;
  /**
   * Produce a value for entries created without one (auto-generated
   * identifiers, sequence codes). Only called on create, never on update.
   */
  generateDefault?(config: FieldConfig): FieldValue;
  /**
   * Computed fields: derive this field's value from the whole entry's data
   * on every write (after normalize/generateDefault of sibling fields).
   * Client-supplied values for computed fields are discarded.
   */
  compute?(
    data: Record<string, FieldValue>,
    config: FieldConfig,
    context?: ComputeContext,
  ): FieldValue;
  /** Plain-text form of a value, used for exports and full-text search. */
  toText?(value: FieldValue, config: FieldConfig): string;
  /** Filter operators this field type supports. */
  operators: readonly FilterOperator[];
}

// ---------------------------------------------------------------------------
// Exporters — pluggable output formats for a table's or an app's records
// (legacy data/export). Server-side and platform-independent: an exporter
// receives resolved fields/rows and a `toText` resolver, and returns file
// bytes. New formats (XLSX, JSON feeds, pushes to other platforms) ship as
// their own packages.
// ---------------------------------------------------------------------------

export interface ExportField {
  id: string;
  kind: string;
  name: string;
  config: FieldConfig;
}

/** Resolve a stored value to plain text via its field type (host-provided). */
export type ToTextResolver = (field: ExportField, value: FieldValue) => string;

export interface ExportTableInput {
  tableName: string;
  fields: ExportField[];
  rows: { data: Record<string, FieldValue> }[];
  toText: ToTextResolver;
}

export interface ExportAppInput {
  appName: string;
  tables: ExportTableInput[];
}

export interface ExportResult {
  content: Uint8Array | string;
  contentType: string;
  /** Filename extension without the dot, e.g. "csv", "json". */
  extension: string;
}

export interface ExporterPlugin {
  /** Unique format kind, e.g. "csv", "json". */
  kind: string;
  /** Human-readable label shown in the export menu. */
  label: string;
  /** One table's records → a file. */
  exportTable(input: ExportTableInput): ExportResult | Promise<ExportResult>;
  /**
   * The whole app → a single file. Optional: when absent, the platform
   * zips the per-table `exportTable` outputs (so CSV needs no zip code).
   */
  exportApp?(input: ExportAppInput): ExportResult | Promise<ExportResult>;
}

/**
 * External data connector (M39): pulls rows from an external source (an HTTP
 * API, a CSV URL, …) so they can be synced into a table for aggregation and
 * analysis. Server-side; the host maps returned rows onto the type's fields.
 */
export interface ConnectorPlugin {
  /** Unique source kind, e.g. "http-json", "csv-url". */
  kind: string;
  /** Human-readable label shown in the connector picker. */
  label: string;
  /**
   * Fetch the current rows from the source. Each row is a flat object keyed by
   * source column name; the host maps those onto field ids by name.
   */
  fetchRows(config: Record<string, unknown>): Promise<Record<string, unknown>[]>;
}

export interface PluginManifest {
  /** npm-style unique name, e.g. "@simitless/field-text". */
  name: string;
  version: string;
  fieldTypes?: FieldTypePlugin[];
  exporters?: ExporterPlugin[];
  connectors?: ConnectorPlugin[];
  // Future extension points, added here as the platform grows:
  // views?: ViewPlugin[];
  // workflowTriggers?: WorkflowTriggerPlugin[];
  // workflowActions?: WorkflowActionPlugin[];
  // importers?: ImporterPlugin[];
}

/** Identity helper that gives addon authors full type inference. */
export function definePlugin(manifest: PluginManifest): PluginManifest {
  return manifest;
}

export class PluginRegistry {
  private manifests: PluginManifest[] = [];
  private fieldTypes = new Map<string, FieldTypePlugin>();
  private exporters = new Map<string, ExporterPlugin>();
  private connectors = new Map<string, ConnectorPlugin>();

  register(manifest: PluginManifest): void {
    this.manifests.push(manifest);
    for (const connector of manifest.connectors ?? []) {
      if (this.connectors.has(connector.kind)) {
        throw new Error(
          `Connector kind "${connector.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.connectors.set(connector.kind, connector);
    }
    for (const fieldType of manifest.fieldTypes ?? []) {
      if (this.fieldTypes.has(fieldType.kind)) {
        throw new Error(
          `Field type kind "${fieldType.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.fieldTypes.set(fieldType.kind, fieldType);
    }
    for (const exporter of manifest.exporters ?? []) {
      if (this.exporters.has(exporter.kind)) {
        throw new Error(
          `Exporter kind "${exporter.kind}" is already registered (while loading ${manifest.name})`,
        );
      }
      this.exporters.set(exporter.kind, exporter);
    }
  }

  getFieldType(kind: string): FieldTypePlugin | undefined {
    return this.fieldTypes.get(kind);
  }

  listFieldTypes(): FieldTypePlugin[] {
    return [...this.fieldTypes.values()];
  }

  getExporter(kind: string): ExporterPlugin | undefined {
    return this.exporters.get(kind);
  }

  listExporters(): ExporterPlugin[] {
    return [...this.exporters.values()];
  }

  getConnector(kind: string): ConnectorPlugin | undefined {
    return this.connectors.get(kind);
  }

  listConnectors(): ConnectorPlugin[] {
    return [...this.connectors.values()];
  }

  listPlugins(): PluginManifest[] {
    return [...this.manifests];
  }
}
