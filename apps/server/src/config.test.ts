import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * `.env.example` documents every key the server reads.
 *
 * The failure this guards against is not a crash. A key added to the schema
 * and not to the example file simply *works locally on its default* and is
 * discovered months later by an operator who needed it — which is how
 * `TRUST_PROXY` came to be missing from the example file while every per-IP
 * rate limit in the product depended on it. Nothing failed; the limits were
 * just quietly keyed on the proxy's address.
 *
 * So the check is source-level and runs without an environment: the two files
 * are compared as text, and a key in one and not the other fails here rather
 * than in production.
 *
 * A commented line counts. The point is that an operator reading the file
 * learns the key exists and what leaving it alone means — not that they are
 * made to set it.
 */

const here = dirname(fileURLToPath(import.meta.url));
const configSource = readFileSync(join(here, "config.ts"), "utf8");
const exampleSource = readFileSync(join(here, "../../../.env.example"), "utf8");

/**
 * The keys the zod schema declares.
 *
 * Read from the source rather than by importing `env`, because importing it
 * parses the real environment — and this test must say the same thing on a
 * laptop, in CI, and on a box that happens to have half of them set.
 */
function schemaKeys(): string[] {
  const body = configSource.slice(
    configSource.indexOf("const envSchema = z.object({"),
    configSource.indexOf("export const env"),
  );
  return [...body.matchAll(/^\s{2}([A-Z][A-Z0-9_]*):/gm)].map((match) => match[1] as string);
}

/**
 * Keys read straight off `process.env`, bypassing the schema.
 *
 * Not a smell in every case, and that is why they are found rather than
 * listed: a **plugin** cannot import the server's config — that is the plugin
 * boundary doing its job — so `@simitless/email-smtp` reads `SMTP_URL` itself.
 * The commercial hook is read before the registry exists. Whatever the reason,
 * an operator still has to be told the key exists, and this is how one that
 * never went through zod still reaches `.env.example`.
 *
 * Scanned from source for the same reason as above: a repo-wide grep is the
 * only thing that finds the key somebody added in a plugin last week.
 */
function directEnvKeys(): string[] {
  const roots = ["../../../apps/server/src", "../../../plugins", "../../../apps/web/src"];
  const found = new Set<string>();
  const walk = (dir: string) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, item.name);
      if (item.isDirectory()) {
        if (item.name !== "node_modules" && item.name !== "dist") walk(path);
        continue;
      }
      if (!/\.tsx?$/.test(item.name) || item.name.includes(".test.")) continue;
      const text = readFileSync(path, "utf8");
      for (const match of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g))
        found.add(match[1] as string);
    }
  };
  for (const root of roots) walk(join(here, root));
  // `TZ` is named in a comment about what the platform does NOT depend on, and
  // is set by the runtime rather than by an operator.
  found.delete("TZ");
  return [...found];
}

/** The keys the example file mentions, set or commented out. */
function exampleKeys(): string[] {
  return [...exampleSource.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map(
    (match) => match[1] as string,
  );
}

describe(".env.example covers the configuration schema", () => {
  it("finds keys in both files", () => {
    // Sanity: if either parser stops matching, everything below passes
    // vacuously, which is the one way this test could lie.
    expect(schemaKeys().length).toBeGreaterThan(20);
    expect(directEnvKeys().length).toBeGreaterThan(0);
    expect(exampleKeys().length).toBeGreaterThan(20);
  });

  it("documents every key the server reads", () => {
    const documented = new Set(exampleKeys());
    const missing = [...new Set([...schemaKeys(), ...directEnvKeys()])].filter(
      (key) => !documented.has(key),
    );
    expect(missing, "add these to .env.example (a commented line is enough)").toEqual([]);
  });

  it("mentions no key the server does not read", () => {
    // The other direction matters too: a key left in the example after being
    // removed from the schema is an operator setting something that does
    // nothing, and believing it took effect.
    //
    // POSTGRES_PASSWORD and DOMAIN are read by docker-compose rather than by
    // the server, so they are documented here and absent from the schema.
    // TRUSTED_PROXIES (B111) is the proxy's: compose hands it to Caddy, which
    // decides with it whose forwarded address to keep.
    const composeOnly = new Set(["POSTGRES_PASSWORD", "DOMAIN", "TRUSTED_PROXIES"]);
    const declared = new Set([...schemaKeys(), ...directEnvKeys()]);
    const stale = exampleKeys().filter((key) => !declared.has(key) && !composeOnly.has(key));
    expect(stale, "these are in .env.example but nothing reads them").toEqual([]);
  });
});
