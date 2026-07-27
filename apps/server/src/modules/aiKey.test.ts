import { describe, expect, it } from "vitest";
import { encryptSecret } from "./credentials";
import { readAiKey } from "./ai";

describe("readAiKey", () => {
  it("decrypts a key stored in the versioned envelope", () => {
    expect(readAiKey(encryptSecret("sk-ant-secret"))).toBe("sk-ant-secret");
  });

  it("passes through a pre-encryption plaintext key (lazy upgrade)", () => {
    // Rows written before the key was encrypted must keep working until the
    // next save re-encrypts them.
    expect(readAiKey("sk-ant-legacy-plaintext")).toBe("sk-ant-legacy-plaintext");
  });

  it("treats an undecryptable value as no key rather than sending garbage", () => {
    expect(readAiKey("v1.bm90.cmVhbA==.dGFtcGVyZWQ=")).toBe("");
  });

  it("handles absent and empty values", () => {
    expect(readAiKey(undefined)).toBe("");
    expect(readAiKey("")).toBe("");
    expect(readAiKey(42)).toBe("");
  });
});
