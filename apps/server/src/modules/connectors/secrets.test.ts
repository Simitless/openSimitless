import { describe, expect, it } from "vitest";
import type { DataDb } from "../../db/routing";
import { encryptSecret } from "../credentials";
import { resolveConnectorSecrets } from "./secrets";

/** Stub the select().from().where().limit() chain `acquireCredentialKey` runs — see credentialPool.test.ts. */
function stubDb(ciphertext: string | null): DataDb {
  const chain = {
    select: () => chain,
    from: () => chain,
    where: () => chain,
    limit: async () =>
      ciphertext === null ? [] : [{ ciphertext, extraCiphertexts: [], rateLimit: null }],
  };
  return chain as unknown as DataDb;
}

describe("resolveConnectorSecrets", () => {
  it("substitutes a {secret:NAME} reference in a string config value", async () => {
    const db = stubDb(encryptSecret("sk-live-123"));
    const resolved = await resolveConnectorSecrets(db, "ws1", {
      baseId: "appXYZ",
      apiKey: "{secret:AIRTABLE_TOKEN}",
    });
    expect(resolved).toEqual({ baseId: "appXYZ", apiKey: "sk-live-123" });
  });

  it("leaves config untouched, and never queries, when nothing references a secret", async () => {
    const db = stubDb(null); // would throw "unknown credential" if ever queried
    const config = { url: "https://example.com", matchFieldId: "f1" };
    expect(await resolveConnectorSecrets(db, "ws1", config)).toEqual(config);
  });

  it("only scans top-level string values — a nested object or number is left as-is", async () => {
    const db = stubDb(null);
    const config = { count: 5, nested: { apiKey: "{secret:X}" } };
    expect(await resolveConnectorSecrets(db, "ws1", config)).toEqual(config);
  });

  it("throws, naming the credential, when it does not exist", async () => {
    const db = stubDb(null);
    await expect(
      resolveConnectorSecrets(db, "ws1", { apiKey: "{secret:MISSING}" }),
    ).rejects.toThrow(/MISSING/);
  });
});
