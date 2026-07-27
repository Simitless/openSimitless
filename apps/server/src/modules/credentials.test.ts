import { describe, expect, it } from "vitest";
import { CREDENTIAL_NAME_RE, decryptSecret, encryptSecret, secretRefsIn } from "./credentials";

describe("credential encryption", () => {
  it("round-trips, with a fresh IV each time", () => {
    const secret = "sk-live-Un53cr3t/¡special+chars=";
    const a = encryptSecret(secret);
    const b = encryptSecret(secret);
    expect(decryptSecret(a)).toBe(secret);
    expect(decryptSecret(b)).toBe(secret);
    // Same plaintext must not produce the same ciphertext — that would leak
    // "these two workspaces use the same key" from a database dump.
    expect(a).not.toBe(b);
    expect(a.startsWith("v1.")).toBe(true);
  });

  it("refuses tampered ciphertext instead of returning garbage", () => {
    const stored = encryptSecret("hello");
    const [v, iv, tag, ct] = stored.split(".");
    const flipped = Buffer.from(ct!, "base64");
    flipped[0] = flipped[0]! ^ 0xff;
    expect(() => decryptSecret(`${v}.${iv}.${tag}.${flipped.toString("base64")}`)).toThrow();
    // A wrong tag fails authentication too (GCM's whole point).
    expect(() =>
      decryptSecret(`${v}.${iv}.${Buffer.alloc(16).toString("base64")}.${ct}`),
    ).toThrow();
    expect(() => decryptSecret("v2.a.b.c")).toThrow(/unrecognised/);
    expect(() => decryptSecret("not-a-credential")).toThrow(/unrecognised/);
  });
});

describe("credential references", () => {
  it("accepts UPPER_SNAKE names and rejects everything else", () => {
    for (const good of ["INSEE_KEY", "A", "OPENCAGE2", "X_1_Y"]) {
      expect(CREDENTIAL_NAME_RE.test(good), good).toBe(true);
    }
    for (const bad of ["insee_key", "1KEY", "_KEY", "KEY-1", "", "A".repeat(65)]) {
      expect(CREDENTIAL_NAME_RE.test(bad), bad).toBe(false);
    }
  });

  it("finds {secret:NAME} references in templates", () => {
    expect(secretRefsIn("https://api.example.com/?key={secret:OPENCAGE}&q={input}")).toEqual([
      "OPENCAGE",
    ]);
    expect(secretRefsIn("Bearer {secret:INSEE_KEY}")).toEqual(["INSEE_KEY"]);
    // Lowercase / malformed refs are NOT matched — they would also never have
    // passed name validation, so nothing silently half-works.
    expect(secretRefsIn("{secret:lowercase} {secret:} {input} {lat}")).toEqual([]);
    expect(secretRefsIn("no refs at all")).toEqual([]);
  });
});
