import { mkdir } from "node:fs/promises";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyInstance } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { ZodError } from "zod";
import { auth } from "./auth/auth";
import { env } from "./config";
import { bus, loadWorkspaceIds } from "./realtime";
import adminRoutes from "./routes/admin";
import aiRoutes, { aiAppRoutes } from "./routes/ai";
import applicationRoutes from "./routes/applications";
import collabRoutes from "./routes/collab";
import dashboardRoutes from "./routes/dashboards";
import docTemplateRoutes from "./routes/docTemplates";
import entryRoutes from "./routes/entries";
import fileRoutes, { uploadsRoot } from "./routes/files";
import ioRoutes from "./routes/io";
import joinRequestRoutes from "./routes/joinRequests";
import meRoutes from "./routes/me";
import searchRoutes from "./routes/search";
import openRoutes from "./routes/open";
import memberRoutes from "./routes/members";
import metaRoutes from "./routes/meta";
import perspectiveRoutes from "./routes/perspectives";
import publicRoutes from "./routes/public";
import workflowRoutes from "./routes/workflows";
import typeRoutes from "./routes/types";
import workspaceRoutes from "./routes/workspaces";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(","),
    credentials: true,
  });
  await app.register(websocket);
  await app.register(multipart, { limits: { fileSize: 20 * 1024 * 1024, files: 1 } });
  await mkdir(uploadsRoot, { recursive: true });
  await app.register(fastifyStatic, {
    root: uploadsRoot,
    prefix: "/files/",
    decorateReply: false,
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: "validation failed", issues: error.issues });
    }
    // Client errors (bad JSON body, payload too large, …) keep their status.
    const status = (error as { statusCode?: unknown }).statusCode;
    if (typeof status === "number" && status >= 400 && status < 500) {
      return reply.code(status).send({ error: (error as Error).message });
    }
    app.log.error(error);
    return reply.code(500).send({ error: "internal error" });
  });

  // Better Auth: convert Fastify request -> web Request for auth.handler.
  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    async handler(request, reply) {
      const url = new URL(request.url, env.BETTER_AUTH_URL);
      const webRequest = new Request(url.toString(), {
        method: request.method,
        headers: fromNodeHeaders(request.headers),
        ...(request.body ? { body: JSON.stringify(request.body) } : {}),
      });
      const response = await auth.handler(webRequest);
      reply.status(response.status);
      response.headers.forEach((value, key) => reply.header(key, value));
      return reply.send(response.body ? await response.text() : null);
    },
  });

  // Realtime invalidation stream — authenticated at upgrade, events scoped
  // to the user's workspace memberships.
  app.get("/ws", { websocket: true }, async (socket, request) => {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session) {
      socket.close(1008, "authentication required");
      return;
    }
    bus.add(socket, {
      userId: session.user.id,
      workspaceIds: await loadWorkspaceIds(session.user.id),
    });
  });

  await app.register(metaRoutes, { prefix: "/api" });
  await app.register(workspaceRoutes, { prefix: "/api" });
  await app.register(applicationRoutes, { prefix: "/api" });
  await app.register(typeRoutes, { prefix: "/api" });
  await app.register(entryRoutes, { prefix: "/api" });
  await app.register(perspectiveRoutes, { prefix: "/api" });
  await app.register(dashboardRoutes, { prefix: "/api" });
  await app.register(ioRoutes, { prefix: "/api" });
  await app.register(workflowRoutes, { prefix: "/api" });
  await app.register(memberRoutes, { prefix: "/api" });
  await app.register(fileRoutes, { prefix: "/api" });
  await app.register(publicRoutes, { prefix: "/api" });
  await app.register(collabRoutes, { prefix: "/api" });
  await app.register(adminRoutes, { prefix: "/api" });
  await app.register(docTemplateRoutes, { prefix: "/api" });
  await app.register(meRoutes, { prefix: "/api" });
  await app.register(openRoutes, { prefix: "/api" });
  await app.register(joinRequestRoutes, { prefix: "/api" });
  await app.register(aiRoutes, { prefix: "/api" });
  await app.register(aiAppRoutes, { prefix: "/api" });
  await app.register(searchRoutes, { prefix: "/api" });

  return app;
}
