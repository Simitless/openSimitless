import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SERVER_VERSION, versionFrom } from "./version";

describe("the server's version", () => {
  /**
   * The regression: under Docker nothing sets `npm_package_version`, so the
   * health check said "dev" in exactly the place a version matters. The
   * value must come from the file, whatever started the process.
   */
  it("is the version in apps/server/package.json, not an environment variable", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    expect(SERVER_VERSION).toBe(pkg.version);
    expect(SERVER_VERSION).not.toBe("dev");
  });

  it("falls back to dev on a file it cannot read a version from", () => {
    expect(versionFrom('{"version":"1.2.3"}')).toBe("1.2.3");
    expect(versionFrom("{}")).toBe("dev");
    expect(versionFrom('{"version":""}')).toBe("dev");
    expect(versionFrom("not json")).toBe("dev");
  });
});
