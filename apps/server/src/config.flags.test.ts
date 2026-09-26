import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { envFlag } from "./config";

describe("envFlag — an on/off setting read the way an operator wrote it", () => {
  /**
   * The bug this replaced: `z.coerce.boolean()` is `Boolean(value)`, so
   * `SCHEMA_TELEMETRY=false` switched the corpus ON.
   */
  it("reads false as false", () => {
    for (const word of ["false", "FALSE", "0", "no", "off", " false "])
      expect(envFlag(true).parse(word), word).toBe(false);
  });

  it("reads true as true", () => {
    for (const word of ["true", "True", "1", "yes", "on"])
      expect(envFlag(false).parse(word), word).toBe(true);
  });

  it("falls back to the default when unset or empty", () => {
    expect(envFlag(false).parse(undefined)).toBe(false);
    expect(envFlag(false).parse("")).toBe(false);
    expect(envFlag(true).parse(undefined)).toBe(true);
  });

  it("refuses a word it does not know rather than guessing", () => {
    expect(() => envFlag(false).parse("disabled")).toThrow(/expected true or false/);
  });

  /**
   * The same trap cannot come back through another key: every boolean in the
   * schema goes through `envFlag`.
   */
  it("is the only boolean parser the config schema uses", () => {
    const source = readFileSync(new URL("./config.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/:\s*z\.coerce\.boolean\(/);
    expect(source).toMatch(/SCHEMA_TELEMETRY: envFlag\(false\)/);
  });
});
