import { randomBytes } from "node:crypto";
import { HOOK_SECRET_BYTES } from "./inboundHooks";

/**
 * The credentials a table's config carries, and keeping them where they belong.
 *
 * Two bearer secrets live in `types.config` on a root table: `createLink` (the
 * B15 public create form — the value *is* the secret) and `inboundHook.secret`
 * (the M45 webhook URL). Whoever holds one can write records into the table
 * without an account, which is the point of them and why they must not travel
 * further than the people who manage them.
 *
 * They used to travel everywhere the config did:
 *
 * - `GET …/types` returned them to every member who could open the app,
 *   viewers included — who could then write through the hook they are not
 *   allowed to write through the UI.
 * - The definition export and the marketplace snapshot copied them verbatim,
 *   so **a marketplace buyer received the publisher's secrets**, and every
 *   install of the listing wrote into its own copy of the table while the
 *   publisher's URL still worked — the same credential answering in two
 *   workspaces.
 *
 * The rules, and where each is applied:
 *
 * 1. A read redacts them for anybody below `schema.edit`, the capability that
 *    mints and revokes them (`redactTypeSecrets`, the types list route).
 * 2. Anything leaving the workspace carries none (`definitionWithoutSecrets`:
 *    the definition export, the marketplace snapshot). An inbound hook keeps
 *    its mapping — that is configuration a maker built on purpose — minus the
 *    secret; a create link, which is nothing *but* the secret, is dropped.
 * 3. Every app created from a definition mints its own (`withFreshTypeSecrets`,
 *    in `insertAppFromDefinition`). That covers install, import, and listings
 *    published before rule 2 existed, which still hold the old secrets at rest.
 *    It covers backup restore too, deliberately: a restore creates a *second*
 *    app beside the original, and two tables answering one URL would split a
 *    sender's deliveries between them at random.
 * 4. Backups and config-history snapshots keep them. Both stay in the
 *    workspace and are read only with admin-level capabilities, and a
 *    snapshot's digest is the certification's evidence — stripping secrets
 *    there would make every recorded digest unverifiable. What a config
 *    restore must not do is bring an *old* secret back to life, since rotating
 *    is how a leaked one is killed: it keeps the live credentials instead
 *    (`withSecretsOf`).
 */

/** The create link's secret length — 24 base64url characters. */
export const CREATE_LINK_SECRET_BYTES = 18;

type Config = Record<string, unknown>;

function asConfig(config: unknown): Config {
  return config && typeof config === "object" && !Array.isArray(config)
    ? { ...(config as Config) }
    : {};
}

/** The config with both credentials removed; the hook's mapping stays. */
export function withoutTypeSecrets(config: unknown): Config {
  const next = asConfig(config);
  delete next.createLink;
  const hook = next.inboundHook;
  if (hook && typeof hook === "object" && !Array.isArray(hook)) {
    const { secret: _secret, ...rest } = hook as Config;
    next.inboundHook = rest;
  }
  return next;
}

/**
 * Redact every row the caller may not manage. `mayManage` answers per table,
 * because `schema.edit` can be granted on one table or one app only.
 */
export function redactTypeSecrets<T extends { id: string; config: unknown }>(
  rows: T[],
  mayManage: (typeId: string) => boolean,
): T[] {
  return rows.map((row) =>
    mayManage(row.id) ? row : { ...row, config: withoutTypeSecrets(row.config) },
  );
}

/** A definition fit to leave the workspace. */
export function definitionWithoutSecrets<D extends { types: { config: unknown }[] }>(
  definition: D,
): D {
  return {
    ...definition,
    types: definition.types.map((node) => ({ ...node, config: withoutTypeSecrets(node.config) })),
  };
}

const mintSecret = (bytes: number) => randomBytes(bytes).toString("base64url");

/**
 * The config a newly created table should hold: whatever credentials the
 * source had are replaced by fresh ones, and a hook stripped of its secret
 * (rule 2) gets one — so an installed integration works, at its own URL.
 */
export function withFreshTypeSecrets(
  config: Record<string, unknown>,
  mint: (bytes: number) => string = mintSecret,
): Record<string, unknown> {
  const next = { ...config };
  if (typeof next.createLink === "string") next.createLink = mint(CREATE_LINK_SECRET_BYTES);
  const hook = next.inboundHook;
  if (hook && typeof hook === "object" && !Array.isArray(hook))
    next.inboundHook = { ...(hook as Config), secret: mint(HOOK_SECRET_BYTES) };
  return next;
}

/**
 * A snapshot's config carrying the live table's credentials instead of its
 * own. A table that has none now gets none back, whatever the snapshot held.
 */
export function withSecretsOf(snapshot: unknown, live: unknown): Config {
  const next = withoutTypeSecrets(snapshot);
  const current = asConfig(live);
  if (typeof current.createLink === "string") next.createLink = current.createLink;
  const liveHook = current.inboundHook as Config | undefined;
  const liveSecret = liveHook && typeof liveHook === "object" ? liveHook.secret : undefined;
  if (typeof liveSecret === "string") {
    // The snapshot's mapping, if it had one, else the live one: a restore
    // rolls configuration back, it just never rolls a credential back.
    const hook = (next.inboundHook as Config | undefined) ?? liveHook;
    next.inboundHook = { ...hook, secret: liveSecret };
  } else {
    delete next.inboundHook;
  }
  return next;
}
