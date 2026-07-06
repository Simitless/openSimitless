import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyInstance } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { ZodError } from "zod";
import { auth } from "./auth/auth";
import { env } from "./config";
import { bus } from "./realtime";
import applicationRoutes from "./routes/applications";
import entryRoutes from "./routes/entries";
import metaRoutes from "./routes/meta";
import typeRoutes from "./routes/types";
import workspaceRoutes from "./routes/workspaces";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(","),
    credentials: true,
  });
  await app.register(websocket);

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: "validation failed", issues: error.issues });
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

  // Realtime invalidation stream.
  // TODO(auth): scope events to workspaces the socket's user is a member of.
  app.get("/ws", { websocket: true }, (socket) => {
    bus.add(socket);
  });

  await app.register(metaRoutes, { prefix: "/api" });
  await app.register(workspaceRoutes, { prefix: "/api" });
  await app.register(applicationRoutes, { prefix: "/api" });
  await app.register(typeRoutes, { prefix: "/api" });
  await app.register(entryRoutes, { prefix: "/api" });

  return app;
}
