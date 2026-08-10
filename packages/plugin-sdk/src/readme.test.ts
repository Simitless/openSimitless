import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The README is this package's whole landing page on npm, and its one code
 * block is the first thing anybody writing an addon copies. It was wrong on
 * the first pass — `definePlugin` requires a `version` the example omitted —
 * and nothing would have said so until a stranger pasted it.
 *
 * So the block is compiled rather than proof-read. The only edit is the import
 * specifier: a reader installs the package, we point the same code at the
 * sources beside it.
 */
const packageRoot = fileURLToPath(new URL("..", import.meta.url));

describe("README", () => {
  it("has a TypeScript example that compiles against this SDK", () => {
    const readme = readFileSync(join(packageRoot, "README.md"), "utf8");
    const block = /```ts\n([\s\S]*?)```/.exec(readme)?.[1];
    expect(block, "README no longer has a ```ts example").toBeDefined();

    const source = String(block).replace(
      /"@simitless\/plugin-sdk"/g,
      `"${join(packageRoot, "src/index.js")}"`,
    );

    // Inside the package, not the system temp dir: the example imports `zod`,
    // and Node only finds it by walking up to this package's node_modules.
    const dir = mkdtempSync(join(packageRoot, ".readme-example-"));
    const file = join(dir, "example.ts");
    writeFileSync(file, source);
    try {
      execFileSync(
        join(packageRoot, "node_modules/.bin/tsc"),
        [
          "--noEmit",
          "--strict",
          "--module",
          "nodenext",
          "--moduleResolution",
          "nodenext",
          "--target",
          "es2022",
          "--skipLibCheck",
          file,
        ],
        { encoding: "utf8", stdio: "pipe" },
      );
    } catch (error) {
      // tsc reports on stdout, so the thrown error's message alone says nothing.
      const { stdout } = error as { stdout?: string };
      throw new Error(`README example does not compile:\n${stdout ?? String(error)}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
