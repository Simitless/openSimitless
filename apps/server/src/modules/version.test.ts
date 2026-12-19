import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildInfo, SERVER_VERSION, versionFrom } from "./version";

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

describe("the deployment's build stamp", () => {
  const started = "2026-12-19T08:00:00.000Z";

  it("says what the deployment stamped", () => {
    expect(
      buildInfo(
        { BUILD_DATE: "2026-12-19T10:26:42Z", BUILD_VERSION: "2026.12.19", GIT_SHA: "a1b2c3d" },
        "0.1.0",
        started,
      ),
    ).toEqual({
      version: "0.1.0",
      release: "2026.12.19",
      sha: "a1b2c3d",
      builtAt: "2026-12-19T10:26:42.000Z",
    });
  });

  /** The open build, and a deployment that sets nothing: still a date. */
  it("falls back to when the server started, and to no release or commit", () => {
    expect(buildInfo({}, "0.1.0", started)).toEqual({
      version: "0.1.0",
      release: null,
      sha: null,
      builtAt: started,
    });
  });

  /** `${GIT_SHA:-}` in a compose file hands over an empty string, not nothing. */
  it("treats an empty or blank value as unset", () => {
    const info = buildInfo({ BUILD_DATE: "", BUILD_VERSION: " ", GIT_SHA: "" }, "0.1.0", started);
    expect(info).toMatchObject({ release: null, sha: null, builtAt: started });
  });

  it("does not pass on a date it cannot read", () => {
    expect(buildInfo({ BUILD_DATE: "last tuesday" }, "0.1.0", started).builtAt).toBe(started);
  });
});
