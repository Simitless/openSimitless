import { ENTITY_ID_SUFFIX_PATTERN } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * Typed identifiers (the TypeID pattern: Stripe-style prefixes over
 * base32-encoded UUIDv7) — `app_01h455vb4pex5vsknk084sn02q`.
 *
 * Why: this platform is operated through APIs, MCP tools and LLM agents,
 * where identifiers constantly cross context boundaries (prompts, satellite
 * app configs, webhook payloads, support threads). A typed ID is
 * self-describing in logs, rejectable *with a teaching error* when pasted
 * into the wrong slot, and impossible to cross-wire between entity types.
 * The suffix encodes a UUIDv7, so ids stay time-ordered — friendly to
 * b-tree indexes on a mutualized instance — and remain convertible to a
 * plain UUID if a subsystem ever needs one.
 *
 * STRICT since 2026-07-27: bare UUIDs are NOT accepted — the switch landed
 * pre-launch with no data to keep, and a UUID escape hatch would blunt the
 * whole point (any uuid would pass any entity's validator). Secrets
 * (`sim_` API tokens, share tokens, create-link secrets) are a separate
 * concept — bearer strings, not identifiers — and never use this registry.
 *
 * The prefix registry below is the naming contract; docs/IDS.md mirrors it.
 */
export const ID_PREFIXES = {
  // control plane
  user: "usr",
  session: "ses",
  account: "acc",
  verification: "ver",
  userEmail: "uem",
  twoFactor: "tfa",
  passkey: "pky",
  knownDevice: "dev",
  workspace: "ws",
  customRole: "rol",
  orphanObject: "orp",
  appGrant: "grt",
  portalOrg: "porg",
  portalInvitation: "pinv",
  invitation: "inv",
  notification: "ntf",
  userAction: "act",
  apiToken: "tok", // the row id; the bearer secret keeps its own sim_ prefix
  joinRequest: "jrq",
  emailLog: "eml",
  errorLog: "elg",
  pageTiming: "ptm",
  workspaceDatabase: "wdb",
  workspaceBackup: "bak",
  aiUsage: "aiu",
  customDomain: "dom",
  marketplaceListing: "mkl",
  prospect: "prs",
  termsAcceptance: "tac",
  /** B38 — a one-time hand-over of a guest account's work to a real account. */
  guestClaim: "gcl",
  /** M37 phase 0 — a schema-level signal for the learning corpus. */
  schemaEvent: "sev",
  /** B42 — a third-party plugin installed into a workspace at runtime. */
  workspacePlugin: "wpl",
  /** B6 P2 — a workspace's SCIM directory connection. */
  scimConnection: "scm",
  // data plane
  application: "app",
  type: "typ", // tables AND fields — both are nodes of the type tree
  entry: "rec",
  perspective: "psp",
  docTemplate: "doc",
  entryHistory: "hst",
  configHistory: "cfg",
  webhookLog: "whl",
  comment: "cmt",
  entryLink: "lnk",
  entryEmail: "ema",
  workflow: "wfl",
  wizard: "wiz",
  wizardRun: "run",
  connector: "con",
  credential: "crd",
  dashboard: "dsh",
  // fallback for identifiers minted outside the registry (should be rare)
  opaque: "oid",
} as const;

export type IdEntity = keyof typeof ID_PREFIXES;

// Crockford base32, lowercase (the TypeID alphabet).
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
// The id SHAPE is defined once, in the plugin SDK (contract surface for
// plugins validating reference values); this module derives from it.
const SUFFIX_RE = new RegExp(`^${ENTITY_ID_SUFFIX_PATTERN}$`);

/** UUIDv7 as 16 bytes: 48-bit unix-ms timestamp, then version/variant/random. */
function uuidv7Bytes(now = Date.now()): Uint8Array {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let ms = BigInt(now);
  for (let i = 5; i >= 0; i--) {
    bytes[i] = Number(ms & 0xffn);
    ms >>= 8n;
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x70; // version 7
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // variant 10
  return bytes;
}

/** 128 bits → 26 base32 chars (two leading zero bits, per the TypeID spec). */
function encodeSuffix(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  let out = "";
  for (let shift = 125n; shift >= 0n; shift -= 5n) {
    out += ALPHABET[Number((value >> shift) & 31n)];
  }
  return out;
}

/** Mint a fresh typed id, e.g. newId("application") → "app_01h4…". */
export function newId(entity: IdEntity, now?: number): string {
  return `${ID_PREFIXES[entity]}_${encodeSuffix(uuidv7Bytes(now))}`;
}

/** The entity an id claims to be, or null (unregistered prefix, garbage). */
export function entityOf(id: string): IdEntity | null {
  const underscore = id.lastIndexOf("_");
  if (underscore === -1) return null;
  const prefix = id.slice(0, underscore);
  const match = (Object.entries(ID_PREFIXES) as [IdEntity, string][]).find(
    ([, candidate]) => candidate === prefix,
  );
  return match && SUFFIX_RE.test(id.slice(underscore + 1)) ? match[0] : null;
}

/** Structurally valid id of the given entity. */
export function isId(entity: IdEntity, value: unknown): boolean {
  if (typeof value !== "string") return false;
  return (
    value.startsWith(`${ID_PREFIXES[entity]}_`) &&
    SUFFIX_RE.test(value.slice(ID_PREFIXES[entity].length + 1))
  );
}

/**
 * Zod schema for route inputs: accepts exactly the entity's typed id, and
 * rejects other entities' ids with a message that says what was received
 * and what belongs there — the error an LLM (or a human) can act on.
 */
export function idSchema(entity: IdEntity) {
  return z.string().superRefine((value, ctx) => {
    if (isId(entity, value)) return;
    const claimed = entityOf(value);
    ctx.addIssue({
      code: "custom",
      message: claimed
        ? `expected a ${entity} id (${ID_PREFIXES[entity]}_…) but received a ${claimed} id (${ID_PREFIXES[claimed]}_…)`
        : `expected a ${entity} id (${ID_PREFIXES[entity]}_…)`,
    });
  });
}

/** Any registered typed id — for polymorphic slots. */
export const anyIdSchema = z.string().refine((value) => entityOf(value) !== null, {
  message: "expected a typed id (prefix_…)",
});
