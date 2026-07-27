import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { DataDb } from "../db/routing";
import { env } from "../config";

const { credentials } = dataSchema;

/**
 * Encryption at rest for workspace credentials (API keys).
 *
 * Threat model: a database dump (backup theft, misconfigured replica) must not
 * yield usable third-party keys. AES-256-GCM with a key derived from a server
 * secret keeps the DB contents useless without the app server's environment.
 * It does NOT protect against a fully compromised app server — nothing
 * application-level does, since the server must be able to use the keys.
 *
 * Key source: `CREDENTIALS_SECRET`, falling back to `BETTER_AUTH_SECRET` so
 * self-hosters get security without another mandatory variable. The fallback
 * has a real cost, stated plainly: rotating the auth secret then breaks
 * decryption of stored credentials. Set CREDENTIALS_SECRET in production.
 *
 * Format: `v1.<iv b64>.<tag b64>.<ciphertext b64>` — versioned so the scheme
 * can change without guessing what old rows contain.
 */

const KEY = scryptSync(
  env.CREDENTIALS_SECRET || env.BETTER_AUTH_SECRET,
  // Fixed application salt: the derivation input is a server secret, not a
  // password — scrypt here is cheap hardening + domain separation, and the
  // constant makes the derivation reproducible across restarts.
  "simitless-credentials-v1",
  32,
);

export const MAX_SECRET_LENGTH = 4096;

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

/** Throws on tampering or a wrong key — never returns garbage silently. */
export function decryptSecret(stored: string): string {
  const [version, iv, tag, ciphertext] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !ciphertext) {
    throw new Error("unrecognised credential format");
  }
  const decipher = createDecipheriv("aes-256-gcm", KEY, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * Decrypt when the value carries our envelope, pass through otherwise.
 *
 * For fields that predate encryption (the app SMTP password): legacy rows hold
 * plaintext and keep working; anything saved from now on is encrypted, so the
 * store converges without a data migration. A tampered ENCRYPTED value still
 * throws — only the un-enveloped form passes through.
 */
export function decryptIfEncrypted(value: string): string {
  return value.startsWith("v1.") && value.split(".").length === 4 ? decryptSecret(value) : value;
}

/** Names are template-referencable identifiers: `{secret:INSEE_KEY}`. */
export const CREDENTIAL_NAME_RE = /^[A-Z][A-Z0-9_]{0,63}$/;

/**
 * Decrypt one credential by name, or null when it does not exist. Server-side
 * only, called at fetch time — the secret never travels through configs.
 */
export async function resolveCredential(
  db: DataDb,
  workspaceId: string,
  name: string,
): Promise<string | null> {
  const [row] = await db
    .select({ ciphertext: credentials.ciphertext })
    .from(credentials)
    .where(and(eq(credentials.workspaceId, workspaceId), eq(credentials.name, name)))
    .limit(1);
  if (!row) return null;
  return decryptSecret(row.ciphertext);
}

/** `{secret:NAME}` references found in a template. */
export function secretRefsIn(template: string): string[] {
  return [...template.matchAll(/\{secret:([A-Z][A-Z0-9_]{0,63})\}/g)].map((match) => match[1]!);
}

/**
 * Substitute `{secret:NAME}` references from an already-resolved map. Throws
 * (naming the missing credential, never echoing any secret) on an unresolved
 * reference — a partial substitution must never be fetched: the placeholder
 * text would be sent to the third party and the response cached as real.
 *
 * Resolution is a separate step (see credentialPool.acquireSecrets) so ONE
 * key acquisition covers every occurrence in a request's URL and headers —
 * otherwise the URL and the Authorization header could draw two different
 * keys, and one outbound request would cost two rate-limit slots.
 */
export function substituteSecrets(
  template: string,
  resolved: ReadonlyMap<string, string>,
  encode: (secret: string) => string = (secret) => secret,
): string {
  return template.replaceAll(/\{secret:([A-Z][A-Z0-9_]{0,63})\}/g, (_, name: string) => {
    const secret = resolved.get(name);
    if (secret === undefined) throw new Error(`unknown credential "${name}"`);
    return encode(secret);
  });
}
