import { mkdir } from "node:fs/promises";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import websocket from "@fastify/websocket";
import { controlSchema } from "@simitless/core";
import { fromNodeHeaders } from "better-auth/node";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { ATTEMPT_WINDOW_MS, authAttemptBuckets } from "./auth/attemptLimits";
import { auth, CLIENT_IP_HEADER, REQUEST_HOST_HEADER } from "./auth/auth";
import {
  authPathOf,
  confinedMayCallAuth,
  confinedWorkspaces,
  encodeScope,
  refusal,
  SCOPE_HEADER,
} from "./auth/confinement";
import { landingPath, scopeOfAuthRequest } from "./auth/domainLink";
import { carriesPassword, passwordRefusal } from "./auth/passwordHost";
import { sessionForWorkspace, sessionOf } from "./auth/session";
import { env } from "./config";
import { authorizeCollabJoin } from "./modules/collabAuth";
import { allowedOrigins, isAllowedOrigin, webSocketOriginAllowed } from "./modules/domainOrigins";
import { normaliseDomain } from "./modules/domains";
import { recordEgress } from "./modules/egress";
import { sayVia, withRequestFacts } from "./modules/requestContext";
import { parseFilesPath, servesAuthorisedPath } from "./modules/filesPath";
import { verifyFileSig } from "./modules/fileUrls";
import { clearRecordedRoutes, recordRoute } from "./modules/openapi";
import { HOUR_MS, MINUTE_MS, tooManyAttempts, tooManyRequests } from "./modules/rateLimit";
import { SITE_LOCALES } from "./modules/seo";
import { isProxyCertificateQuestion } from "./modules/proxyAsk";
import { scopeForHost } from "./modules/sessionScope";
import { trustProxyOption } from "./modules/trustProxy";
import { bus, loadWorkspaceIds } from "./realtime";
import adminRoutes from "./routes/admin";
import aiRoutes, { aiAppRoutes } from "./routes/ai";
import applicationRoutes from "./routes/applications";
import backupRoutes from "./routes/backups";
import collabRoutes from "./routes/collab";
import commentRoutes from "./routes/comments";
import configHistoryRoutes from "./routes/configHistory";
import connectorRoutes from "./routes/connectors";
import createLinkRoutes from "./routes/createLinks";
import credentialRoutes from "./routes/credentials";
import dashboardRoutes from "./routes/dashboards";
import docTemplateRoutes from "./routes/docTemplates";
import domainRoutes from "./routes/domains";
import entryRoutes from "./routes/entries";
import issueRoutes from "./routes/issue";
import feedbackRoutes from "./routes/feedback";
import handoverRoutes from "./routes/handover";
import fileAccessRoutes from "./routes/fileAccess";
import fileRoutes, { uploadsRoot } from "./routes/files";
import guestClaimRoutes from "./routes/guestClaim";
import inboundHookRoutes from "./routes/inboundHooks";
import ioRoutes from "./routes/io";
import joinRequestRoutes from "./routes/joinRequests";
import legacyImportRoutes from "./routes/legacyImport";
import linkedFromRoutes from "./routes/linkedFrom";
import compareRoutes from "./routes/compare";
import matrixRoutes from "./routes/matrix";
import placeRoutes from "./routes/places";
import timelineRoutes from "./routes/timeline";
import marketplaceRoutes from "./routes/marketplace";
import meRoutes from "./routes/me";
import memberRoutes from "./routes/members";
import metaRoutes from "./routes/meta";
import openRoutes from "./routes/open";
import pageShareRoutes from "./routes/pageShares";
import perspectiveRoutes from "./routes/perspectives";
import portalRoutes from "./routes/portal";
import publicRoutes from "./routes/public";
import roleRoutes from "./routes/roles";
import scimRoutes from "./routes/scim";
import searchRoutes from "./routes/search";
import seoRoutes from "./routes/seo";
import telemetryRoutes from "./routes/telemetry";
import templateRoutes from "./routes/templates";
import typeRoutes from "./routes/types";
import wizardRoutes from "./routes/wizards";
import workflowRoutes from "./routes/workflows";
import workspacePluginRoutes from "./routes/workspacePlugins";
import workspaceRoutes from "./routes/workspaces";

/**
 * Which workspace a response should be billed to, or null.
 *
 * Two sources, and no third: the `:workspaceId` route parameter, which every
 * workspace-scoped route in the API carries, and the first path segment of
 * `/files/`, which is where the local driver's uploads live. Guessing from
 * anything looser — a body field, a referer — would attribute bytes to a
 * workspace on somebody else's say-so, and an attribution that can be wrong is
 * worse than one that is absent.
 */
export function workspaceOfRequest(request: { params?: unknown; url?: string }): string | null {
  const fromParams = (request.params as { workspaceId?: unknown } | undefined)?.workspaceId;
  if (typeof fromParams === "string" && fromParams) return fromParams;
  const url = request.url ?? "";
  if (!url.startsWith("/files/")) return null;
  const segment = url.slice("/files/".length).split(/[?#/]/)[0] ?? "";
  try {
    return decodeURIComponent(segment) || null;
  } catch {
    return null;
  }
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: true, trustProxy: trustProxyOption(env.TRUST_PROXY) });

  // Record every route registration so the OpenAPI document describes what the
  // server actually serves (see modules/openapi). Must be added before the
  // route registrations below.
  clearRecordedRoutes();
  app.addHook("onRoute", recordRoute);

  // B142 — every request gets a place to keep what it learns about itself
  // (`modules/requestContext.ts`), before anything else runs: the rest of
  // the request, hooks and handler and whatever they leave running, happens
  // inside this call. The callback form on purpose. `done` is the
  // continuation, and running it in the store is what puts everything after
  // it there; an async hook would return first and continue outside.
  app.addHook("onRequest", (_request, _reply, done) => {
    withRequestFacts(done);
  });

  /**
   * Count what leaves, per workspace (docs/OPERATIONS.md §Bandwidth).
   *
   * `onResponse` rather than `onSend`, because it fires for **every** response
   * including the static-file ones @fastify/static serves and the 302 the S3
   * driver answers with — and those two are the whole reason this exists.
   * Egress is billed per gigabyte, and until now nothing counted a byte of it.
   *
   * The workspace comes from the route parameter where there is one, and from
   * the `/files/<workspaceId>/…` path otherwise. A response that belongs to no
   * workspace — sign-in, health, the template catalogue — is not attributed to
   * one rather than being attributed to the wrong one.
   *
   * Deliberately cheap and synchronous: no database write happens here, only a
   * counter in a Map (see `modules/egress.ts` for why it buffers).
   */
  app.addHook("onResponse", async (request, reply) => {
    try {
      const workspaceId = workspaceOfRequest(request);
      if (!workspaceId) return;
      // 302s carry no body; the object's bytes are counted in
      // `routes/fileAccess.ts`, which is the only place that knows which
      // object was authorised.
      if (reply.statusCode === 302) return;
      const length = Number(reply.getHeader("content-length"));
      recordEgress(workspaceId, Number.isFinite(length) ? length : null);
    } catch {
      // Accounting must never turn a served response into a logged error.
    }
  });

  // No response from this server is ever meant to be sniffed into a type it
  // did not declare — JSON read as HTML is how an echoed value becomes markup.
  // One hook rather than a header per route, so a new route cannot forget it.
  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    return payload;
  });

  await app.register(cors, {
    // Same allow-list Better Auth trusts: the platform's configured origins,
    // and a verified custom domain or apps-domain host — that one only for a
    // request arriving on that same host (B158). Refreshed on a short TTL so
    // revoking a domain withdraws its access without a restart. Never
    // `true`/reflect-any — `credentials: true` with a reflected origin would
    // let any site on the internet make authenticated calls on a visitor's
    // behalf. A delegator rather than an `origin` function, because the
    // answer now depends on the request's host and not on the origin alone.
    delegator: (request, callback) => {
      const origin = request.headers.origin;
      // Same-origin and non-browser callers send no Origin header.
      if (!origin) return callback(null, { origin: false, credentials: true });
      isAllowedOrigin(origin, request.headers.host).then(
        (allowed) => callback(null, { origin: allowed ? origin : false, credentials: true }),
        (error) => callback(error as Error),
      );
    },
  });
  await app.register(websocket);
  await app.register(multipart, { limits: { fileSize: 20 * 1024 * 1024, files: 1 } });
  await mkdir(uploadsRoot, { recursive: true });

  // Registered BEFORE @fastify/static on purpose: Fastify applies onRequest
  // hooks that exist when a route is registered, so a hook added afterwards
  // would never run for the static routes — silently serving every upload
  // unauthenticated.
  //
  // Authorise every /files request: a random leaked URL must not be world
  // readable. Access is granted to (a) a signed, expiring URL — how public /
  // portal / share pages expose an image to logged-out viewers — OR (b) a
  // logged-in member of the file's workspace (their session cookie). Anything
  // else is 403. The path is /files/<workspaceId>/<fileName>, read by
  // `parseFilesPath`, which refuses traversal rather than normalising it — see
  // modules/filesPath.ts for the cross-workspace read that used to get through.
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/files/")) return;
    const parsed = parseFilesPath(request.url);
    if (!parsed) return reply.code(404).send({ error: "not found" });
    const { workspaceId, fileName } = parsed;
    // Parse from the raw URL — request.query isn't guaranteed populated at onRequest.
    const query = new URLSearchParams(request.url.split("?")[1] ?? "");

    if (
      verifyFileSig(
        workspaceId,
        fileName,
        query.get("exp") ?? undefined,
        query.get("sig") ?? undefined,
        Date.now() / 1000,
      )
    )
      return;

    const session = await sessionForWorkspace(request.headers, workspaceId);
    if (session) {
      const memberOf = await loadWorkspaceIds(session.userId);
      if (memberOf.has(workspaceId)) return;
    }
    return reply.code(403).send({ error: "forbidden" });
  });

  await app.register(fastifyStatic, {
    root: uploadsRoot,
    prefix: "/files/",
    decorateReply: false,
    // Serve only the path the hook above authorised. Redundant while the two
    // agree, which is the point: if the router or `send` ever reads a URL
    // differently, this turns the disagreement into a 404.
    allowedPath: (pathname, _root, request) => servesAuthorisedPath(pathname, request.url),
    // Uploads are user-controlled bytes served same-origin. An uploaded SVG or
    // HTML file would otherwise execute script in our origin when opened
    // directly (stored XSS). Force download on direct navigation, forbid MIME
    // sniffing, and sandbox — none of which affects <img>/<video> embedding,
    // so icons and image fields still render inline.
    setHeaders: (reply) => {
      reply.header("Content-Disposition", "attachment");
      reply.header("X-Content-Type-Options", "nosniff");
      reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
    },
  });

  /**
   * A per-IP budget over the unauthenticated read surfaces — open apps,
   * shared views, create-link forms, the public template catalogue and the
   * domain resolver. These hit Postgres without a session to bound them, so
   * they are what a scraper or a cheap denial-of-service reaches for. The
   * default is generous enough that a human browsing a public app (or a
   * link-preview bot) never notices.
   *
   * Deliberately NOT covered: `/api/auth/*` (its minting paths have their own
   * tighter limit above, and session reads must stay unthrottled), `/files/*`
   * (already authorised per request, and one page can legitimately pull
   * dozens of images), and `/api/health` and `/api/ready` (infrastructure
   * health checks must never be throttled; readiness costs one `SELECT 1`). `/api/openapi.json` and `/api/meta/*` are also left
   * out — registry listings, not database reads.
   */
  const PUBLIC_PREFIXES = [
    "/api/open/",
    "/api/public/",
    "/api/create/",
    "/api/hooks/",
    "/api/templates",
    "/api/portal/",
  ];
  /**
   * B25's SEO/meta routes (`routes/seo.ts`) are registered WITHOUT the /api
   * prefix so Caddy can route them straight to the server, which also put
   * them outside the `/api/...` check above — `sitemap.xml` alone scans
   * every workspace's database on every hit, unauthenticated, making it the
   * single most expensive public endpoint the server has. They share the
   * same "public-read" budget as the /api/ surfaces above rather than a
   * separate one. Each also has a `/:locale` variant (`SITE_LOCALES`), so an
   * unlocalized and a localized hit on the same page must count against the
   * same budget rather than doubling it.
   */
  const PUBLIC_SEO_PATHS = [
    "/robots.txt",
    "/sitemap.xml",
    "/welcome",
    "/templates",
    "/open/",
    "/p/",
    "/create/",
    "/portal/",
  ];
  const LOCALE_PATH_RE = new RegExp(`^/(?:${SITE_LOCALES.join("|")})(/|$)`);
  function isPublicSeoPath(path: string): boolean {
    const unlocalized = path.replace(LOCALE_PATH_RE, "/");
    return PUBLIC_SEO_PATHS.some(
      (candidate) => unlocalized === candidate || unlocalized.startsWith(candidate),
    );
  }
  app.addHook("onRequest", async (request, reply) => {
    const path = request.url.split("?")[0] ?? "";
    const isPublicApi = PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix));
    if (!isPublicApi && !isPublicSeoPath(path)) return;
    // B111 — the proxy asking whether it may get a certificate is not a
    // visitor, and must not share one visitor's budget across every custom
    // domain there is (modules/proxyAsk.ts).
    if (
      isProxyCertificateQuestion({
        url: request.url,
        peer: request.raw.socket.remoteAddress,
        forwardedFor: request.headers["x-forwarded-for"],
      })
    )
      return;
    const limited = await tooManyRequests(request, reply, {
      bucket: "public-read",
      windowMs: MINUTE_MS,
      max: env.RATE_LIMIT_PUBLIC_PER_MINUTE,
    });
    if (limited) return reply;
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: "validation failed", issues: error.issues });
    }
    // Client errors (bad JSON body, payload too large, …) keep their status.
    const status = (error as { statusCode?: unknown }).statusCode;
    if (typeof status === "number" && status >= 400 && status < 500) {
      return reply.code(status).send({ error: (error as Error).message });
    }
    /**
     * A deliberate 5xx is somebody else's failure, and it keeps its status and
     * its message.
     *
     * This branch is why `chatComplete` has always tagged a provider HTTP
     * error `statusCode: 502` and the caller has always seen `500 internal
     * error` anyway: the status was set, read, and then dropped by the range
     * check above. So an unreachable or misconfigured AI provider reported
     * itself to the user as an internal fault and to the operator as a row in
     * the error log — which is the wrong person's problem in both directions.
     *
     * And it is deliberately NOT recorded below. That log exists so an
     * operator can find what they can fix; a provider timing out is not that,
     * and burying the real entries under it is how the log stops being read.
     */
    if (typeof status === "number" && status >= 500 && status < 600) {
      app.log.warn({ err: error, status }, "upstream failure");
      return reply.code(status).send({ error: (error as Error).message });
    }
    app.log.error(error);
    // B26: unexpected errors land in the admin error log (fire-and-forget).
    void import("./db/control").then(({ controlDb }) =>
      controlDb
        .insert(controlSchema.errorLog)
        .values({
          method: request.method,
          path: request.url.split("?")[0]?.slice(0, 500) ?? "",
          message: (error as Error).message?.slice(0, 2000) || "unknown error",
          stack: (error as Error).stack?.slice(0, 8000) ?? null,
          userId: request.userId ?? null,
        })
        .catch(() => {}),
    );
    return reply.code(500).send({ error: "internal error" });
  });

  // Better Auth: convert Fastify request -> web Request for auth.handler.
  //
  // Wrapped in its own plugin scope so the form parser below applies to the
  // auth routes and nowhere else. B6 P3's SAML assertion consumer receives an
  // `application/x-www-form-urlencoded` POST — that is what the SAML POST
  // binding is — and Fastify answers 415 for a content type it has no parser
  // for, before any handler runs. Exactly the shape of the bug B6 P2 hit with
  // `application/scim+json`, and invisible in the same way: the endpoint looks
  // wired up and every real request bounces off it.
  await app.register(async (authScope) => {
    authScope.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string" },
      (_request, body, done) => {
        try {
          done(null, Object.fromEntries(new URLSearchParams(body as string)));
        } catch (error) {
          done(error as Error, undefined);
        }
      },
    );
    authScope.route({
      method: ["GET", "POST"],
      url: "/api/auth/*",
      /**
       * Account-minting endpoints are the platform's cheapest abuse surface:
       * every call creates a real user row, and M32's public "try this template"
       * button plus M48's portal sign-up both invite unauthenticated callers to
       * use them. Better Auth has its own limiter, but it only arms itself in
       * production and counts in per-process memory — so this one runs in every
       * environment and shares Redis across instances when configured.
       *
       * Only the minting paths are limited; reads like `/get-session` fire on
       * every page load and must not be throttled.
       */
      async preHandler(request, reply) {
        const path = request.url.split("?")[0] ?? "";
        // L1 — credential guesses, per address and per account.
        const attempts = authAttemptBuckets(
          { path, ip: request.ip, body: request.body, cookie: request.headers.cookie },
          { perIp: env.RATE_LIMIT_SIGNIN_PER_IP, perAccount: env.RATE_LIMIT_SIGNIN_PER_ACCOUNT },
        );
        if (await tooManyAttempts(reply, attempts, ATTEMPT_WINDOW_MS)) return reply;
        // B130 — these routes never pass `requireUser`, and they are the ones
        // that change a password, an address, a second factor. A session made
        // on a custom domain that could reach them could make itself a whole
        // one. Looked up only for a path that is not a way in or out, so the
        // `get-session` every page makes costs nothing extra.
        if (!confinedMayCallAuth(authPathOf(request.url, env.BETTER_AUTH_URL))) {
          const session = await sessionOf(request.headers);
          if (session?.scope) {
            return reply.code(403).send({ error: refusal(session.scope), confined: true });
          }
        }
        // B135 — no password is taken on a custom domain, whichever of these
        // routes it was sent to (`auth/passwordHost.ts`). After the limiter,
        // so that guesses sent here are counted like guesses sent anywhere,
        // and after the refusal above, which says the more exact thing to a
        // session that may not manage the account at all. The host is only
        // looked up for a request that carries one.
        if (carriesPassword(request.body)) {
          const onDomain = await scopeForHost(request.headers.host);
          if (onDomain) return reply.code(403).send(passwordRefusal(onDomain, env.WEB_URL));
        }
        const mints =
          path.includes("/sign-up") ||
          path.includes("/sign-in/anonymous") ||
          path.includes("/sign-in/magic-link");
        if (!mints) return;
        const limited = await tooManyRequests(request, reply, {
          bucket: "auth-mint",
          windowMs: HOUR_MS,
          max: env.RATE_LIMIT_SIGNUP_PER_HOUR,
          message: "too many accounts created from this address — please try again later",
        });
        // Returning the reply tells Fastify the response is handled and stops
        // the lifecycle before the auth handler runs.
        if (limited) return reply;
      },
      async handler(request, reply) {
        const url = new URL(request.url, env.BETTER_AUTH_URL);
        const headers = fromNodeHeaders(request.headers);
        // The body is re-encoded as JSON whatever it arrived as, so the header
        // has to say so. A form POST forwarded with its original
        // `x-www-form-urlencoded` type would reach Better Auth as a JSON string
        // it then tries to read as a form, and every field would be absent —
        // which presents as "the IdP sent nothing", not as an encoding bug.
        if (request.body) headers.set("content-type", "application/json");
        // The client address as Fastify resolved it under TRUST_PROXY — set,
        // never forwarded, so a caller cannot choose what Better Auth records
        // on the session or keys its own limiter by. See CLIENT_IP_HEADER.
        headers.set(CLIENT_IP_HEADER, request.ip);
        // B158 — the host this arrived on, for `trustedOrigins`: the request
        // handed to Better Auth carries the platform's URL whatever host it
        // came to. Set the same way, never forwarded.
        headers.delete(REQUEST_HOST_HEADER);
        if (request.headers.host) headers.set(REQUEST_HOST_HEADER, request.headers.host);
        // B130 — where this sign-in was asked for, decided here from the host
        // and set the same way: overwritten, never forwarded. The session
        // hook refuses to create a session that arrives without it.
        //
        // B133 — unless the request carries its scope in itself: a sign-in
        // link issued for a customer's domain is being followed. Then the
        // token says what the session is for, and says it wherever the link
        // is presented — which is what stops a link collected on a tenant's
        // hostname being turned into a whole session on this one.
        const bound = scopeOfAuthRequest(
          authPathOf(request.url, env.BETTER_AUTH_URL),
          url.searchParams,
        );
        const scope = bound ?? (await scopeForHost(request.headers.host));
        headers.set(SCOPE_HEADER, encodeScope(scope));
        // B142 — a session about to be made here is made on this domain, and
        // what the sign-in itself writes down (a sign-in that looks unlike
        // this person's others, say) should say so.
        sayVia(scope?.domain);
        const webRequest = new Request(url.toString(), {
          method: request.method,
          headers,
          ...(request.body ? { body: JSON.stringify(request.body) } : {}),
        });
        const response = await auth.handler(webRequest);
        // B133 — a domain's link followed on that domain lands on that
        // domain. Not when it was presented anywhere else: then the library's
        // own redirect stands, and nobody is helped to a tenant's hostname.
        const landing =
          bound && normaliseDomain(request.headers.host ?? "") === bound.domain
            ? landingPath(response.headers.get("location"), env.BETTER_AUTH_URL)
            : null;
        reply.status(response.status);
        response.headers.forEach((value, key) => {
          reply.header(key, landing && key.toLowerCase() === "location" ? landing : value);
        });
        return reply.send(response.body ? await response.text() : null);
      },
    });
  });

  // Realtime invalidation stream — authenticated at upgrade, events scoped
  // to the user's workspace memberships.
  // L6 — refused before the upgrade, so a foreign page gets an HTTP 403
  // rather than an open socket carrying its visitor's session. See
  // `webSocketOriginAllowed` for why a missing Origin is not refused.
  const refuseForeignOrigin = async (
    request: { headers: { origin?: string; host?: string } },
    reply: { code: (status: number) => { send: (body: unknown) => unknown } },
  ) => {
    if (
      !webSocketOriginAllowed(request.headers.origin, request.headers.host, await allowedOrigins())
    ) {
      return reply.code(403).send({ error: "this origin may not open a socket here" });
    }
  };

  app.get(
    "/ws",
    { websocket: true, preValidation: refuseForeignOrigin },
    async (socket, request) => {
      const session = await sessionOf(request.headers);
      if (!session) {
        socket.close(1008, "authentication required");
        return;
      }
      // B130: a socket opened by a confined session hears about its own
      // workspace only — now, and when membership is re-read (realtime.ts).
      bus.add(socket, {
        userId: session.userId,
        scope: session.scope,
        workspaceIds: confinedWorkspaces(await loadWorkspaceIds(session.userId), session.scope),
      });
    },
  );

  // Rich-text collaborative editing (Mβ): a Yjs sync server over the same WS.
  // The Yjs doc is schema-agnostic CRDT state kept in memory (y-websocket
  // utils); the field value is still persisted as HTML by the client on save.
  //
  // Collaborative editing is a WRITE, so the join is authorised with the same
  // controls as editing the field via REST — app access, field write-ACL, type
  // write-access and row-level ownership — not merely workspace membership
  // (which leaked ACL-hidden field content to any member). The client sends the
  // ids as query params; the server RE-DERIVES the doc room from the authorised
  // ids, so a client can never join a field it isn't cleared for by crafting
  // the URL. See modules/collabAuth.ts.
  const { setupWSConnection, setPersistence } = await import("y-websocket/bin/utils");

  // The authorised room name, handed from the preValidation hook below to the
  // handler. Keyed by request and deleted on pickup; weak so an upgrade that
  // never reaches the handler cannot hold the entry.
  const collabDocNames = new WeakMap<object, string>();

  // Let a room die with the last person in it.
  //
  // y-websocket keeps every doc it has ever created in a module-level map, and
  // the only line that removes one sits inside `if (conns.size === 0 &&
  // persistence !== null)`. With no persistence configured that branch never
  // runs, so rooms are immortal: an in-memory second copy of a value whose home
  // is Postgres, never reconciled with it, one per (record × field) ever opened.
  //
  // Two things follow. The map grows without bound for the life of the process.
  // And any write that does not come through the editor — a workflow action, an
  // importer, an AI draft, a translation, a plain API PATCH — lands in Postgres
  // while the room still holds the old text; the next person to open the field
  // is shown the room, because the client only seeds a room it finds empty, and
  // their first keystroke saves that stale text back over the write.
  //
  // Registering a persistence layer flips that branch on. The hooks themselves
  // are deliberately empty: the durable copy is the sanitized HTML the client
  // PATCHes on save, which is what history, exports and search already read.
  // We want the eviction, not a second store — the point is precisely that
  // Postgres stays the only home.
  setPersistence({
    bindState: async () => {},
    writeState: async () => {},
    provider: null,
  });

  /**
   * Authorise BEFORE the upgrade, so the handler itself can be synchronous.
   *
   * This used to be one async handler: two awaited database round trips —
   * the session, then the field ACL — and only then `setupWSConnection`. But
   * the socket is already open and the client does not wait to be invited. Yjs
   * sends its opening sync step the moment the connection is up, which landed
   * in that gap with no `message` listener attached yet and was dropped on the
   * floor. The client never got the reply that step was asking for, so
   * `provider.synced` stayed false for the life of the connection.
   *
   * Nothing looked broken, which is why it survived: edits still flowed, so
   * two people could type at each other quite happily. Only the things that
   * ask "has this room synced yet?" were affected — and seeding a room from
   * stored HTML is exactly that question, which is why a record could open
   * into an empty editor.
   *
   * A `preValidation` hook runs before the upgrade completes, so a refusal is
   * an ordinary HTTP status rather than a socket closed a moment after it
   * opened, and the handler that remains attaches its listeners in the same
   * tick it is handed the socket. There is no gap left to lose a message in.
   */
  app.get<{ Querystring: Record<string, string | undefined> }>(
    "/ws/collab/:room",
    {
      websocket: true,
      preValidation: async (request, reply) => {
        if (
          !webSocketOriginAllowed(
            request.headers.origin,
            request.headers.host,
            await allowedOrigins(),
          )
        )
          return reply.code(403).send({ error: "this origin may not open a socket here" });
        const { workspaceId, appId, typeId, entryId, fieldId } = request.query;
        // B130: read for the workspace the room is in, so a session confined
        // to another one is refused here as it is everywhere else.
        const session = workspaceId
          ? await sessionForWorkspace(request.headers, workspaceId)
          : await sessionOf(request.headers);
        if (!session) return reply.code(401).send({ error: "authentication required" });
        if (!workspaceId || !appId || !typeId || !entryId || !fieldId)
          return reply.code(400).send({ error: "missing collab target" });
        const docName = await authorizeCollabJoin({
          userId: session.userId,
          workspaceId,
          appId,
          typeId,
          entryId,
          fieldId,
        });
        if (!docName) return reply.code(403).send({ error: "forbidden" });
        // The server-derived room, carried to the handler. The client's own
        // room path is never trusted for identity — see modules/collabAuth.
        collabDocNames.set(request, docName);
      },
    },
    (socket, request) => {
      const docName = collabDocNames.get(request);
      collabDocNames.delete(request);
      if (!docName) {
        socket.close(1011, "collab init failed");
        return;
      }
      try {
        setupWSConnection(socket, request.raw, { docName, gc: true });
      } catch (error) {
        request.log.error({ err: error }, "collab setupWSConnection failed");
        socket.close(1011, "collab init failed");
      }
    },
  );

  await app.register(metaRoutes, { prefix: "/api" });
  await app.register(workspaceRoutes, { prefix: "/api" });
  await app.register(workspacePluginRoutes, { prefix: "/api" });
  await app.register(scimRoutes, { prefix: "/api" });
  await app.register(applicationRoutes, { prefix: "/api" });
  await app.register(legacyImportRoutes, { prefix: "/api" });
  await app.register(backupRoutes, { prefix: "/api" });
  await app.register(typeRoutes, { prefix: "/api" });
  await app.register(entryRoutes, { prefix: "/api" });
  await app.register(issueRoutes, { prefix: "/api" });
  await app.register(perspectiveRoutes, { prefix: "/api" });
  await app.register(pageShareRoutes, { prefix: "/api" });
  await app.register(dashboardRoutes, { prefix: "/api" });
  await app.register(configHistoryRoutes, { prefix: "/api" });
  await app.register(ioRoutes, { prefix: "/api" });
  await app.register(workflowRoutes, { prefix: "/api" });
  await app.register(wizardRoutes, { prefix: "/api" });
  await app.register(memberRoutes, { prefix: "/api" });
  await app.register(credentialRoutes, { prefix: "/api" });
  await app.register(fileRoutes, { prefix: "/api" });
  // Reading a stored file: signed token OR member session, so a guest on a
  // public app can load an image. Registered separately from `fileRoutes`,
  // whose hooks are members-only — see routes/fileAccess.ts.
  await app.register(fileAccessRoutes, { prefix: "/api" });
  await app.register(publicRoutes, { prefix: "/api" });
  await app.register(collabRoutes, { prefix: "/api" });
  await app.register(commentRoutes, { prefix: "/api" });
  await app.register(linkedFromRoutes, { prefix: "/api" });
  await app.register(timelineRoutes, { prefix: "/api" });
  await app.register(placeRoutes, { prefix: "/api" });
  await app.register(matrixRoutes, { prefix: "/api" });
  await app.register(compareRoutes, { prefix: "/api" });
  await app.register(adminRoutes, { prefix: "/api" });
  await app.register(docTemplateRoutes, { prefix: "/api" });
  await app.register(meRoutes, { prefix: "/api" });
  await app.register(guestClaimRoutes, { prefix: "/api" });
  await app.register(feedbackRoutes, { prefix: "/api" });
  await app.register(handoverRoutes, { prefix: "/api" });
  await app.register(telemetryRoutes, { prefix: "/api" });
  await app.register(openRoutes, { prefix: "/api" });
  await app.register(createLinkRoutes, { prefix: "/api" });
  await app.register(inboundHookRoutes, { prefix: "/api" });
  await app.register(portalRoutes, { prefix: "/api" });
  await app.register(connectorRoutes, { prefix: "/api" });
  await app.register(roleRoutes, { prefix: "/api" });
  await app.register(domainRoutes, { prefix: "/api" });
  await app.register(templateRoutes, { prefix: "/api" });
  await app.register(marketplaceRoutes, { prefix: "/api" });
  await app.register(joinRequestRoutes, { prefix: "/api" });
  await app.register(aiRoutes, { prefix: "/api" });
  await app.register(aiAppRoutes, { prefix: "/api" });
  await app.register(searchRoutes, { prefix: "/api" });
  // B25: robots.txt / sitemap.xml / bot meta pages — deliberately un-prefixed
  // (Caddy routes these paths straight to the server).
  await app.register(seoRoutes);

  return app;
}
