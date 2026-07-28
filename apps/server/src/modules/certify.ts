import { createHash } from "node:crypto";
import type { StoredData } from "@simitless/core";

/**
 * M41 certification primitives: a deterministic serialization of any JSON
 * value (recursively sorted object keys) and the SHA-256 digest built on
 * it. The digest of an app's canonical definition is its **configuration
 * fingerprint**: recompute it any time and compare with the attestation
 * recorded at lock time to prove the configuration is unchanged.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryValue]) => entryValue !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([key, entryValue]) => `${JSON.stringify(key)}:${stableStringify(entryValue)}`)
    .join(",")}}`;
}

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

interface DefinitionLike {
  types: { id: string }[];
  perspectives?: Record<string, unknown>[];
  dashboards?: Record<string, unknown>[];
  workflows?: Record<string, unknown>[];
}

/** Row order from the database is not deterministic — sort before hashing. */
function sortById<T extends { id?: unknown }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => String(a.id ?? "").localeCompare(String(b.id ?? "")));
}

export function canonicalDigest(definition: DefinitionLike): string {
  const canonical = {
    ...definition,
    types: sortById(definition.types),
    perspectives: sortById(definition.perspectives ?? []),
    dashboards: sortById(definition.dashboards ?? []),
    workflows: sortById(definition.workflows ?? []),
  };
  return sha256(stableStringify(canonical));
}

/** One link of the tamper-evident history chain. */
export function chainHashOf(
  previous: string | null,
  input: { entryId: string; action: string; data: StoredData },
): string {
  return sha256(
    `${previous ?? "genesis"}|${input.entryId}|${input.action}|${stableStringify(input.data)}`,
  );
}

/**
 * Chain link for a configuration version. Separate from the entry chain so the
 * two trails can never collide, and so changing one scheme cannot silently
 * alter the other's hashes.
 */
export function configChainHashOf(
  previous: string | null,
  input: { appId: string; action: string; digest: string },
): string {
  return sha256(`${previous ?? "genesis"}|${input.appId}|${input.action}|${input.digest}`);
}
