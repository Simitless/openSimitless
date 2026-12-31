import { afterEach, describe, expect, it, vi } from "vitest";

/** B166 — reading an object back out of S3, which only an email does. */
async function s3With(answer: () => Response) {
  for (const [key, value] of Object.entries({
    S3_BUCKET: "bucket",
    S3_ENDPOINT: "https://s3.example.test",
    S3_ACCESS_KEY_ID: "id",
    S3_SECRET_ACCESS_KEY: "secret",
  }))
    vi.stubEnv(key, value);
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (request: Request | string) => {
    asked.push(typeof request === "string" ? request : request.url);
    return answer();
  });
  vi.resetModules();
  const { storage } = await import("./storage");
  expect(storage.kind).toBe("s3");
  return { storage, asked };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("storage.read on S3", () => {
  it("returns the object's bytes", async () => {
    const { storage, asked } = await s3With(() => new Response("hello"));
    expect((await storage.read("ws/app/a.txt", 100))?.toString()).toBe("hello");
    expect(asked[0]).toContain("https://s3.example.test/bucket/ws/app/a.txt");
  });

  it("says too large from the header, without reading it", async () => {
    const { storage } = await s3With(
      () => new Response("hello", { headers: { "content-length": "5000" } }),
    );
    expect(await storage.read("ws/a.txt", 100)).toBe("too-large");
  });

  it("answers null for an object that is not there", async () => {
    const { storage } = await s3With(() => new Response("", { status: 404 }));
    expect(await storage.read("ws/a.txt", 100)).toBeNull();
  });
});
