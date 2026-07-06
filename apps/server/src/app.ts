import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { env } from "./config";
import { bus } from "./realtime";
import applicationRoutes from "./routes/applications";
import entryRoutes from "./routes/entries";
import metaRoutes from "./routes/meta";
import typeRoutes from "./routes/types";
import workspaceRoutes from "./routes/workspaces";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: env.CORS_ORIGIN.split(",") });
  await app.register(websocket);

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: "validation failed", issues: error.issues });
    }
    app.log.error(error);
    return reply.code(500).send({ error: "internal error" });
  });

  // Realtime invalidation stream.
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
