import { ID_PREFIXES, type IdEntity } from "@simitless/core";
import { ENTITY_ID_PATTERN, type FieldTypePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * OpenAPI 3.1 description of this deployment's HTTP API, **derived from the
 * routes Fastify actually serves** rather than hand-maintained beside them.
 *
 * Every route registration is recorded through an `onRoute` hook, so a new
 * endpoint appears in the document the moment it exists and a deleted one
 * disappears — the drift that makes hand-written API docs worthless cannot
 * happen here. What still has to be supplied per route is the *detail*
 * (summary, request/response schemas): attach a `schema` to the route and it
 * is converted from zod automatically.
 *
 * Why this matters more than usual: the platform is meant to be operated by
 * API callers, MCP tools and LLM agents. A machine-readable contract that
 * names the typed-id shape of every parameter is how a caller catches a
 * cross-wired id before sending the request rather than after.
 */

export interface RecordedRoute {
  method: string;
  /** Fastify path with `:params`, e.g. /api/workspaces/:workspaceId. */
  url: string;
  schema?: RouteSchema;
}

/**
 * What a route may declare for the document, inside Fastify's `schema` option.
 *
 * The zod fields are deliberately NOT named `body`/`querystring`/`response`:
 * those are Fastify's own keys and it would try to compile them as JSON Schema
 * (and then validate and, worse, serialize responses against them, silently
 * stripping fields). These keys are inert to Fastify — nothing here changes
 * request handling, it only describes it.
 */
export interface RouteSchema {
  summary?: string;
  description?: string;
  tags?: string[];
  /** Zod schema of the JSON request body. */
  zodBody?: z.ZodType;
  /** Zod schema of the query string. */
  zodQuery?: z.ZodType;
  /** Response body per status code, e.g. { 200: entrySchema }. */
  zodResponse?: Record<number, z.ZodType>;
  /** Marks an endpoint that is intentionally undocumented (internal). */
  hidden?: boolean;
}

declare module "fastify" {
  interface FastifySchema extends RouteSchema {}
}

const routes: RecordedRoute[] = [];

/** Called from the `onRoute` hook for every registration. */
export function recordRoute(route: { method: string | string[]; url: string; schema?: unknown }) {
  const methods = Array.isArray(route.method) ? route.method : [route.method];
  for (const method of methods) {
    // HEAD is auto-generated alongside GET and adds nothing to a contract.
    if (method === "HEAD" || method === "OPTIONS") continue;
    routes.push({ method, url: route.url, schema: route.schema as RouteSchema | undefined });
  }
}

export function recordedRoutes(): RecordedRoute[] {
  return routes;
}

/** Reset — tests build several app instances in one process. */
export function clearRecordedRoutes(): void {
  routes.length = 0;
}

// ---------------------------------------------------------------------------
// Path params
// ---------------------------------------------------------------------------

/**
 * Which entity a path parameter names, so the document can state the exact
 * typed-id shape a caller must send. `:workspaceId` → the `ws_…` pattern.
 */
const PARAM_ENTITY: Record<string, IdEntity> = {
  workspaceId: "workspace",
  appId: "application",
  typeId: "type",
  entryId: "entry",
  fieldId: "type",
  parentId: "entry",
  userId: "user",
  perspectiveId: "perspective",
  dashboardId: "dashboard",
  workflowId: "workflow",
  wizardId: "wizard",
  runId: "wizardRun",
  templateId: "docTemplate",
  backupId: "workspaceBackup",
  connectorId: "connector",
  credentialId: "credential",
  domainId: "customDomain",
  roleId: "customRole",
  versionId: "configHistory",
  invitationId: "invitation",
  requestId: "joinRequest",
  notificationId: "notification",
  tokenId: "apiToken",
};

/** `/api/w/:workspaceId` → `/api/w/{workspaceId}` (OpenAPI templating). */
export function toOpenApiPath(url: string): string {
  return url.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

export function paramNames(url: string): string[] {
  return [...url.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => match[1]!);
}

function parameterFor(name: string) {
  const entity = PARAM_ENTITY[name];
  const schema: Record<string, unknown> = { type: "string" };
  if (entity) {
    schema.pattern = `^${ID_PREFIXES[entity]}_${ENTITY_ID_PATTERN.split("_")[1]}$`;
    schema.examples = [`${ID_PREFIXES[entity]}_01h455vb4pex5vsknk084sn02q`];
  }
  return {
    name,
    in: "path" as const,
    required: true,
    ...(entity ? { description: `A ${entity} id (typed id — see docs/IDS.md).` } : {}),
    schema,
  };
}

/** Group endpoints by their first meaningful path segment. */
export function tagFor(url: string): string {
  const parts = url.split("/").filter(Boolean);
  if (parts[0] !== "api") return parts[0] ?? "root";
  const second = parts[1] ?? "misc";
  if (second === "workspaces" && parts[3] === "applications") return "applications";
  // /api/openapi.json, /api/health → the meta surface.
  if (second.includes(".")) return "meta";
  return second.replace(/^:/, "") || "misc";
}

/**
 * Whether a recorded route belongs in the API contract.
 *
 * Excluded: anything outside `/api` (the SEO bot pages, `robots.txt`,
 * `sitemap.xml` and the static file routes are HTML/asset surfaces, not the
 * JSON API), wildcard mounts such as the Better Auth catch-all — whose real
 * endpoints are Better Auth's to document — and routes marked `hidden`.
 *
 * Exported so the generator and its tests share one definition; a rule that
 * lived in two places would eventually disagree.
 */
export function isDocumentable(route: RecordedRoute): boolean {
  if (route.schema?.hidden) return false;
  if (route.url.includes("*")) return false;
  return route.url.startsWith("/api/");
}

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

/**
 * Rewrite zod's `#/$defs/…` references to OpenAPI's component namespace.
 *
 * A schema tagged `.meta({ id })` converts to a `$ref` plus a `$defs` entry.
 * OpenAPI has no `$defs` at the document root, so the entries are hoisted into
 * `components.schemas` and every reference re-pointed — which means a shape
 * used by ten routes is described once and named, instead of inlined ten times.
 */
function repoint(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(repoint);
  if (node === null || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    out[key] =
      key === "$ref" && typeof value === "string" && value.startsWith("#/$defs/")
        ? `#/components/schemas/${value.slice("#/$defs/".length)}`
        : repoint(value);
  }
  return out;
}

function jsonSchema(schema: z.ZodType, defs?: Record<string, unknown>): Record<string, unknown> {
  // `io: "input"` documents what a caller must SEND: fields with defaults are
  // optional on the way in, even though the parsed value always has them.
  const converted = z.toJSONSchema(schema, { io: "input", target: "draft-2020-12" }) as Record<
    string,
    unknown
  >;
  delete converted.$schema;
  const hoisted = converted.$defs as Record<string, unknown> | undefined;
  delete converted.$defs;
  if (hoisted && defs)
    for (const [name, definition] of Object.entries(hoisted))
      defs[name] ??= repoint(definition) as Record<string, unknown>;
  return repoint(converted) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Field-type components (DESIGN-FIELD-TYPES.md §6)
// ---------------------------------------------------------------------------

/**
 * A field type that was declared with `defineFieldType`, and so carries the
 * zod schemas the document can describe. Plugins predating the migration — or
 * third-party ones — simply do not, and get an honest "any" rather than an
 * invented shape.
 */
interface TypedLike extends FieldTypePlugin {
  configSchema?: z.ZodType;
  valueSchemaFor?(config: unknown): z.ZodType;
}

/** `dropdownselect` → `Dropdownselect`, so components read as names. */
function componentName(kind: string): string {
  return kind.charAt(0).toUpperCase() + kind.slice(1).replace(/[^A-Za-z0-9]/g, "");
}

/**
 * One component per kind for the value it stores and the config it takes, plus
 * `FieldValue` and `FieldConfig` as the unions of those.
 *
 * ## Why the unions are `anyOf`, and what that says about §6
 *
 * §6 asks for a **discriminated** union — `oneOf` the per-kind components with
 * `discriminator: { propertyName: "kind" }`. A discriminator has to name a
 * property that is actually on the wire, and today a record's `data` is keyed
 * by field id and holds the bare value with no `kind` beside it. That property
 * arrives with the `Cell` sweep (§10 Q2).
 *
 * The undiscriminated fallback is `anyOf`, not `oneOf`, and the difference is
 * not stylistic: `oneOf` demands **exactly one** member match, and across 56
 * kinds there are only 22 distinct value shapes. Sixteen kinds store a plain
 * string, four an integer, three a list of strings; `button` and `calculation`
 * accept anything at all, so every value of every kind matches at least two
 * members. A `oneOf` here would reject the entire API. `anyOf` says the true
 * thing — a value is one of these shapes — and settles which one by the
 * owning field's `kind`, read from the types endpoint.
 *
 * That ambiguity is the argument for the sweep rather than an argument against
 * the document: a tag on the wire is what turns 56 named shapes from a
 * catalogue into something a generator can switch on.
 *
 * Config-derived kinds are resolved against an empty config, which is the only
 * generic answer available — `multinamedselect` stores a list whatever the
 * options are, and the options are a per-field fact the document cannot know.
 */
function fieldTypeComponents(fieldTypes: FieldTypePlugin[]): Record<string, unknown> {
  const schemas: Record<string, unknown> = {};
  const valueRefs: { $ref: string }[] = [];
  const configRefs: { $ref: string }[] = [];
  const cellRefs: { $ref: string }[] = [];
  const cellMapping: Record<string, string> = {};

  for (const fieldType of [...fieldTypes].sort((a, b) => a.kind.localeCompare(b.kind))) {
    const typed = fieldType as TypedLike;
    const name = componentName(fieldType.kind);
    const described = `The ${fieldType.name} kind (\`${fieldType.kind}\`)`;

    // A plugin the migration has not reached says so, rather than claiming a
    // shape nobody declared.
    const undeclared = { description: `${described}: this plugin declares no schema.` };

    schemas[`${name}Value`] = typed.valueSchemaFor
      ? { ...jsonSchema(typed.valueSchemaFor({}), schemas), description: `${described} value.` }
      : undeclared;
    if (typed.configSchema) {
      schemas[`${name}Config`] = {
        ...jsonSchema(typed.configSchema, schemas),
        description: `${described} configuration.`,
      };
      configRefs.push({ $ref: `#/components/schemas/${name}Config` });
    }
    valueRefs.push({ $ref: `#/components/schemas/${name}Value` });

    // One cell component per kind, describing both states in one schema so the
    // discriminator stays a single `kind` lookup: a valid cell, and the same
    // cell carrying `invalid: true` with the unparseable original under `raw`.
    schemas[`${name}Cell`] = {
      type: "object",
      description: `${described} value, tagged with its kind.`,
      required: ["kind", "value"],
      properties: {
        kind: { const: fieldType.kind },
        value: {
          anyOf: [{ $ref: `#/components/schemas/${name}Value` }, { type: "null" }],
        },
        invalid: { const: true, description: "Present only when the value did not parse." },
        raw: { description: "What was stored, when `invalid`." },
        error: { type: "string", description: "Why it did not parse, when `invalid`." },
      },
    };
    cellRefs.push({ $ref: `#/components/schemas/${name}Cell` });
    cellMapping[fieldType.kind] = `#/components/schemas/${name}Cell`;
  }

  schemas.FieldValue = {
    description:
      "A stored field value, untagged. Enumerates the possibilities rather than " +
      "discriminating between them — `Cell` is the tagged form and the one responses use.",
    anyOf: valueRefs,
  };
  // The discriminated union §6 asked for, now that a value carries its kind.
  schemas.Cell = {
    description:
      "A field's value with its kind attached — what a record's `data` carries. " +
      "`kind` is the discriminator: switch on it and `value` is narrowed to that " +
      "kind's schema. A value that did not parse against its kind arrives with " +
      "`invalid: true`, `value: null`, the original under `raw` and a one-line " +
      "`error`, so one bad cell degrades itself and the request still succeeds.",
    oneOf: cellRefs,
    discriminator: { propertyName: "kind", mapping: cellMapping },
  };
  schemas.FieldConfig = {
    description:
      "A field's configuration. The shape is decided by the `kind` sent alongside it; " +
      "every kind's configuration is named here, and unknown keys are ignored.",
    anyOf: configRefs,
  };
  // `entryDataSchema` is tagged `.meta({ id: "EntryData" })`, so zod hoists it
  // as an anonymous map; naming its values here is the whole point of the tag.
  schemas.EntryData = {
    type: "object",
    description:
      "A record's values, keyed by field id. Responses carry `Cell`s; a request " +
      "may send either a `Cell` (echoing back what was read) or the bare value.",
    propertyNames: { type: "string" },
    additionalProperties: {
      anyOf: [{ $ref: "#/components/schemas/Cell" }, { $ref: "#/components/schemas/FieldValue" }],
    },
  };
  return schemas;
}

export interface OpenApiOptions {
  version: string;
  serverUrl: string;
  /** Registered field types, for the per-kind components of design §6. */
  fieldTypes?: FieldTypePlugin[];
}

export function buildOpenApiDocument(options: OpenApiOptions): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  /** Components hoisted out of route schemas tagged with `.meta({ id })`. */
  const hoisted: Record<string, unknown> = {};

  for (const route of recordedRoutes()) {
    if (!isDocumentable(route)) continue;
    const path = toOpenApiPath(route.url);
    const method = route.method.toLowerCase();
    const schema = route.schema;

    const operation: Record<string, unknown> = {
      tags: schema?.tags ?? [tagFor(route.url)],
      ...(schema?.summary ? { summary: schema.summary } : {}),
      ...(schema?.description ? { description: schema.description } : {}),
      responses: {
        ...(schema?.zodResponse
          ? Object.fromEntries(
              Object.entries(schema.zodResponse).map(([status, responseSchema]) => [
                status,
                {
                  description: "Success",
                  content: { "application/json": { schema: jsonSchema(responseSchema, hoisted) } },
                },
              ]),
            )
          : { "2XX": { description: "Success" } }),
        "4XX": {
          description: "Refused — validation, authentication, authorization or rate limit",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
        },
      },
    };

    const params = paramNames(route.url);
    if (params.length > 0) operation.parameters = params.map(parameterFor);
    if (schema?.zodQuery) {
      const query = jsonSchema(schema.zodQuery, hoisted);
      const properties = (query.properties ?? {}) as Record<string, Record<string, unknown>>;
      const required = (query.required ?? []) as string[];
      operation.parameters = [
        ...((operation.parameters as unknown[]) ?? []),
        ...Object.entries(properties).map(([name, propertySchema]) => ({
          name,
          in: "query" as const,
          required: required.includes(name),
          schema: propertySchema,
        })),
      ];
    }
    if (schema?.zodBody) {
      operation.requestBody = {
        required: true,
        content: { "application/json": { schema: jsonSchema(schema.zodBody, hoisted) } },
      };
    }

    paths[path] ??= {};
    paths[path]![method] = operation;
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Simitless Platform API",
      version: options.version,
      description:
        "The whole platform is reachable over this API — the web app uses nothing else. " +
        "Authenticate with a session cookie or a personal `sim_…` token " +
        "(`Authorization: Bearer sim_…`); tokens can be scoped to one workspace and/or " +
        "read-only. Identifiers are typed ids (`ws_…`, `app_…`, `rec_…`): the prefix names " +
        "the entity, so a cross-wired id is refused with an error naming both. " +
        "A date & time sent without an offset (`2026-08-04T14:00`) is read in the zone named " +
        "by the `X-Time-Zone` header, else the workspace's time zone, else UTC (or in the " +
        "field's own zone if it is pinned to one); send `Z` or an offset to be exact.",
    },
    servers: [{ url: options.serverUrl }],
    components: {
      securitySchemes: {
        sessionCookie: { type: "apiKey", in: "cookie", name: "better-auth.session_token" },
        apiToken: { type: "http", scheme: "bearer", bearerFormat: "sim_…" },
      },
      schemas: {
        // Order matters only for readability; explicit definitions win over a
        // shape hoisted out of a route schema with the same name.
        ...hoisted,
        ...(options.fieldTypes ? fieldTypeComponents(options.fieldTypes) : {}),
        Error: {
          type: "object",
          properties: {
            error: { type: "string", description: "Human-readable reason." },
            errors: {
              type: "array",
              description: "Per-field validation errors, when the input was the problem.",
              items: {
                type: "object",
                properties: { fieldId: { type: "string" }, message: { type: "string" } },
              },
            },
          },
        },
      },
    },
    security: [{ sessionCookie: [] }, { apiToken: [] }],
    paths,
  };
}
