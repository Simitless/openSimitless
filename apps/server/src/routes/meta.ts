import { createHash } from "node:crypto";
import fastifyStatic from "@fastify/static";
import { OPEN_CAPABILITIES } from "@simitless/core";
import type { FastifyInstance } from "fastify";
import { absolutePath as swaggerUiPath } from "swagger-ui-dist";
import { env } from "../config";
import { htmlPage } from "../modules/html";
import { checkReadiness } from "../modules/lifecycle";
import { buildOpenApiDocument } from "../modules/openapi";
import { buildInfo, SERVER_VERSION } from "../modules/version";
import { directionsOf } from "../modules/connectors/merge";
import { registry } from "../plugins";

export default async function metaRoutes(app: FastifyInstance) {
  // Liveness: touches nothing, so a database blip never gets every instance
  // restarted at once. Readiness is `/ready` below — see modules/lifecycle.ts.
  // Deploy identification (legacy lastDeployedDate): the app's "Last update"
  // line reads it from here (#525). Nothing in it is more than a deployment
  // already says by answering, and a monitor wants it without signing in.
  app.get("/health", async () => ({
    ok: true,
    service: "simitless-server",
    // Named one by one rather than handing over process.env: what the stamp
    // reads is then visible here, and to config.test.ts, which keeps
    // .env.example honest.
    ...buildInfo({
      BUILD_DATE: process.env.BUILD_DATE,
      BUILD_VERSION: process.env.BUILD_VERSION,
      GIT_SHA: process.env.GIT_SHA,
    }),
  }));

  /** Readiness: control database (and Redis) reachable, and not shutting down. */
  app.get("/ready", async (_request, reply) => {
    const { status, body } = await checkReadiness();
    return reply.code(status).send(body);
  });

  /**
   * The machine-readable API contract (OpenAPI 3.1), derived from the routes
   * this server actually serves. Public: it describes the shape of the API,
   * never any data, and a client generator or MCP tool needs it before it can
   * authenticate.
   */
  app.get("/openapi.json", async (request, reply) => {
    reply.header("Content-Type", "application/json; charset=utf-8");
    const forwardedProto = (request.headers["x-forwarded-proto"] as string | undefined)
      ?.split(",")[0]
      ?.trim();
    const origin = `${forwardedProto ?? request.protocol}://${request.headers.host ?? "localhost"}`;
    return buildOpenApiDocument({
      version: SERVER_VERSION,
      serverUrl: origin,
      // Per-kind value and config components (DESIGN-FIELD-TYPES.md §6). Read
      // from the live registry, so a deployment with extra plugins documents
      // them and one without does not promise them.
      fieldTypes: registry.listFieldTypes(),
    });
  });

  /** Field types available on this deployment (from the plugin registry). */
  /** B33: what the signup form needs before any session exists. */
  app.get("/meta/terms", async () => ({
    version: env.TERMS_VERSION,
    termsUrl: env.PLATFORM_TERMS_URL || null,
    privacyUrl: env.PLATFORM_PRIVACY_URL || null,
    /**
     * Whether this deployment collects the M37 corpus at all.
     *
     * The signup form asks for research consent only when the answer is yes.
     * Asking otherwise would be worse than pointless: it puts a question in
     * front of somebody that this deployment cannot act on either way, and a
     * consent screen that does nothing teaches people that consent screens do
     * nothing.
     */
    schemaTelemetry: env.SCHEMA_TELEMETRY,
  }));

  /**
   * B6 — how this deployment signs makers in, beyond email/password. Public
   * for the same reason `signup-mode` is: it reveals a deployment-wide
   * capability the sign-in page needs before anyone is signed in, and
   * nothing per-account.
   */
  app.get("/meta/auth", async () => {
    const { configuredSso, configuredSamlSso, passkeysAvailable } = await import("../auth/auth");
    // Two independent fields rather than one "sso": the buttons they draw are
    // not the same gesture. OIDC goes through the client's `signIn.social`;
    // SAML is a plain link, because the browser has to leave with a GET.
    // B56's `passkeys` is a third: whether this deployment mounted the routes
    // at all, which the browser cannot infer from its own WebAuthn support.
    return {
      sso: configuredSso(),
      samlSso: configuredSamlSso(),
      passkeys: passkeysAvailable(),
      // B130 — the platform's own address. On a customer's domain the web
      // app has no other way to know where the account is managed: it is
      // served the same bundle there, from that domain.
      platformUrl: env.WEB_URL,
    };
  });

  /**
   * B42 P2 — where this deployment's admins discover installable plugins.
   * Only the URL: the browser fetches the catalogue itself, as it already
   * does for a manifest, so the server stays out of the fetch path entirely.
   */
  app.get("/meta/plugin-catalogue", async () => ({
    url: env.PLUGIN_CATALOGUE_URL || null,
  }));

  /**
   * B73 — the tile server this deployment draws maps from.
   *
   * Public and unauthenticated on purpose: a shared view or a published page
   * can carry a map, and a visitor with no session still has to be able to
   * draw it. There is nothing here an operator has not already decided to
   * serve to every browser that loads a map.
   */
  app.get("/meta/map-tiles", async () => ({
    url: env.MAP_TILE_URL,
    attribution: env.MAP_TILE_ATTRIBUTION,
    // B169: whether a map may offer the way by road.
    roads: env.ROUTER_URL.trim() !== "",
  }));

  app.get("/meta/field-types", async () => {
    return registry.listFieldTypes().map((fieldType) => ({
      kind: fieldType.kind,
      name: fieldType.name,
      operators: fieldType.operators,
    }));
  });

  app.get("/meta/plugins", async () => {
    return registry.listPlugins().map((plugin) => ({
      name: plugin.name,
      version: plugin.version,
      fieldTypes: (plugin.fieldTypes ?? []).map((f) => f.kind),
    }));
  });

  /** Available export formats (M44 exporters). */
  app.get("/meta/exporters", async () => {
    return registry.listExporters().map((exporter) => ({
      kind: exporter.kind,
      label: exporter.label,
      app: typeof exporter.exportApp === "function",
    }));
  });

  /**
   * Available workflow actions (M44 P1), with what each needs configured.
   *
   * The workflow editor renders from this rather than from a hard-coded list,
   * which is what lets a deployment that installs a Slack-action package get it
   * in the picker without a UI change — and what M45's visual editor will build
   * each step's form from.
   */
  app.get("/meta/workflow-actions", async () => {
    return registry.listWorkflowActions().map((action) => ({
      kind: action.kind,
      label: action.label,
      configFields: action.configFields ?? [],
    }));
  });

  /**
   * Available workflow triggers (M44 P1) — what can start a workflow here.
   *
   * `events` and `scheduled` are facts the editor cannot derive: a trigger with
   * neither is one only a person starts, which is what "Manual" is and what a
   * third-party trigger may also be.
   */
  app.get("/meta/workflow-triggers", async () => {
    return registry.listWorkflowTriggers().map((trigger) => ({
      kind: trigger.kind,
      label: trigger.label,
      configFields: trigger.configFields ?? [],
      events: trigger.events ?? [],
      scheduled: typeof trigger.isDue === "function",
    }));
  });

  /** Available data connectors (M39). */
  app.get("/meta/connectors", async () => {
    return registry.listConnectors().map((connector) => ({
      kind: connector.kind,
      label: connector.label,
      configFields: connector.configFields ?? [],
      twoWay: connector.twoWay !== undefined,
    }));
  });

  /** B173 — which ways each field kind can go in a connector that writes both ways. */
  app.get("/meta/sync-directions", async () =>
    Object.fromEntries(
      registry.listFieldTypes().map((type) => [type.kind, directionsOf(type.kind)]),
    ),
  );

  /** Grantable capabilities for custom roles (M56); commercial ones excluded. */
  app.get("/meta/capabilities", async () => OPEN_CAPABILITIES);

  /**
   * OpenAPI P3: a rendered reference for the document above. Swagger UI's
   * bundled assets, served from this app rather than a CDN — the reference
   * page then works offline and never depends on a third party being up.
   * "Try it out" calls `/api/openapi.json`'s own server, same origin, so a
   * signed-in browser's session cookie authenticates it automatically.
   */
  await app.register(fastifyStatic, {
    root: swaggerUiPath(),
    prefix: "/docs/assets/",
    decorateReply: false,
  });
  app.get("/docs", async (_request, reply) => {
    htmlPage(reply, SWAGGER_CSP);
    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Simitless API reference</title>
    <link rel="stylesheet" href="/api/docs/assets/swagger-ui.css" />
    <link rel="icon" href="/api/docs/assets/favicon-32x32.png" />
    <style>body { margin: 0; }</style>
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/api/docs/assets/swagger-ui-bundle.js"></script>
    <script src="/api/docs/assets/swagger-ui-standalone-preset.js"></script>
    <script>${SWAGGER_INIT}</script>
  </body>
</html>
`;
  });
}

const SWAGGER_INIT = `
      window.ui = SwaggerUIBundle({
        url: "/api/openapi.json",
        dom_id: "#swagger-ui",
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: "StandaloneLayout",
      });
    `;

/**
 * The reference page's policy. Scripts only from this origin plus the one
 * inline block above, admitted by its hash — computed from the same constant
 * the page prints, so the two cannot drift, and `'unsafe-inline'` (which would
 * admit any injected script too) is never needed. Swagger UI styles itself
 * inline and draws its icons from data: URLs; everything else, the spec and
 * "try it out" included, is this origin.
 */
const SWAGGER_CSP = [
  "default-src 'self'",
  `script-src 'self' 'sha256-${createHash("sha256").update(SWAGGER_INIT).digest("base64")}'`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");
