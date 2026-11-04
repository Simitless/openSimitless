import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseFilesPath, servesAuthorisedPath } from "./filesPath";

describe("parseFilesPath", () => {
  it("reads the workspace and the file below it", () => {
    expect(parseFilesPath("/files/ws_1/app_1/typ_1/photo-1a2b3c4d.png")).toEqual({
      workspaceId: "ws_1",
      fileName: "app_1/typ_1/photo-1a2b3c4d.png",
    });
    expect(parseFilesPath("/files/ws_1/logo.png?exp=1&sig=abc")).toEqual({
      workspaceId: "ws_1",
      fileName: "logo.png",
    });
  });

  it("decodes each segment once, so an escaped legacy name still resolves", () => {
    expect(parseFilesPath("/files/ws_1/Facture%20n%C2%B03%20(final).pdf")).toEqual({
      workspaceId: "ws_1",
      fileName: "Facture n°3 (final).pdf",
    });
  });

  it("refuses anything outside /files/ or without a file", () => {
    expect(parseFilesPath("/api/files/ws_1/a.png")).toBeNull();
    expect(parseFilesPath("/files/")).toBeNull();
    expect(parseFilesPath("/files/ws_1")).toBeNull();
    expect(parseFilesPath("/files/ws_1/")).toBeNull();
  });

  // Every one of these was, or could become, `<victim>/<file>` after the
  // static handler's own decode-and-normalise, while the old hook read the
  // workspace as `mine`.
  const traversals = [
    "/files/mine/../victim/secret.pdf",
    "/files/mine/..%2fvictim/secret.pdf",
    "/files/mine/..%2Fvictim/secret.pdf",
    "/files/mine/%2e%2e/victim/secret.pdf",
    "/files/mine/%2E%2E/victim/secret.pdf",
    "/files/mine/.%2e/victim/secret.pdf",
    "/files/mine/%2e%2e%2fvictim%2fsecret.pdf",
    "/files/mine/%252e%252e/victim/secret.pdf",
    "/files/mine/%252e%252e%252fvictim/secret.pdf",
    "/files/mine/..%5cvictim/secret.pdf",
    "/files/mine/..\\victim/secret.pdf",
    "/files/mine/%5c..%5cvictim%5csecret.pdf",
    "/files/mine/./secret.pdf",
    "/files/mine/%2e/secret.pdf",
    "/files/../victim/secret.pdf",
    "/files/%2e%2e/victim/secret.pdf",
    "/files/..%2fvictim/secret.pdf",
    "/files/mine%2f..%2fvictim/secret.pdf",
    "/files/mine//victim/secret.pdf",
    "/files//victim/secret.pdf",
    "/files/mine/secret.pdf%00.png",
    "/files/mine/secret%0a.pdf",
    "/files/mine/a%25.pdf",
    "/files/mine/%E0%A4%A.pdf",
  ];
  it.each(traversals)("refuses %s", (url) => {
    expect(parseFilesPath(url)).toBeNull();
  });
});

describe("servesAuthorisedPath", () => {
  it("accepts exactly the path the hook parsed", () => {
    expect(servesAuthorisedPath("/ws_1/app_1/a.png", "/files/ws_1/app_1/a.png?sig=x")).toBe(true);
    expect(servesAuthorisedPath("/ws_1/a b.png", "/files/ws_1/a%20b.png")).toBe(true);
  });

  it("refuses a path that differs from the authorised one", () => {
    expect(servesAuthorisedPath("/victim/a.png", "/files/mine/a.png")).toBe(false);
    expect(servesAuthorisedPath("/mine/../victim/a.png", "/files/mine/..%2fvictim/a.png")).toBe(
      false,
    );
  });
});

/**
 * The same wiring `app.ts` uses, against real @fastify/static on a real
 * directory — so the assertion is about what reaches the disk, not about what
 * the parser thinks. The hook here is the authoriser with the session half
 * taken out: `mine` is the only workspace the caller belongs to.
 */
describe("static serving holds to the authorised path", () => {
  let root: string;
  let app: FastifyInstance;

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), "files-path-"));
    await mkdir(path.join(root, "mine"), { recursive: true });
    await mkdir(path.join(root, "victim"), { recursive: true });
    await writeFile(path.join(root, "mine", "own file.txt"), "mine");
    await writeFile(path.join(root, "victim", "secret.txt"), "victim");

    app = Fastify();
    app.addHook("onRequest", async (request, reply) => {
      if (!request.url.startsWith("/files/")) return;
      const parsed = parseFilesPath(request.url);
      if (!parsed) return reply.code(404).send({ error: "not found" });
      if (parsed.workspaceId !== "mine") return reply.code(403).send({ error: "forbidden" });
    });
    await app.register(fastifyStatic, {
      root,
      prefix: "/files/",
      decorateReply: false,
      allowedPath: (pathname, _root, request) => servesAuthorisedPath(pathname, request.url),
    });
  });

  afterAll(async () => {
    await app.close();
    await rm(root, { recursive: true, force: true });
  });

  it("serves the caller's own file, escaped name and all", async () => {
    const response = await app.inject({ method: "GET", url: "/files/mine/own%20file.txt" });
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe("mine");
  });

  it("refuses the other workspace directly", async () => {
    const response = await app.inject({ method: "GET", url: "/files/victim/secret.txt" });
    expect(response.statusCode).toBe(403);
  });

  it.each([
    "/files/mine/..%2fvictim/secret.txt",
    "/files/mine/..%2Fvictim%2Fsecret.txt",
    "/files/mine/%252e%252e/victim/secret.txt",
    "/files/mine/..%5cvictim/secret.txt",
  ])("never serves the other workspace through %s", async (url) => {
    const response = await app.inject({ method: "GET", url });
    expect(response.statusCode).not.toBe(200);
    expect(response.body).not.toContain("victim");
  });
});
