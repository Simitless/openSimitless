/**
 * B6 P2 — SCIM 2.0 (RFC 7643/7644) user provisioning.
 *
 * B6 P1 answered "how does somebody sign in through our IdP". This answers
 * the other half of running a directory: who is a member at all, and — the
 * part that matters more — who has *stopped* being one. Sign-in through an
 * IdP already stops working when an account is disabled there, but the
 * workspace membership, the audit trail's idea of who is in the team, and
 * anything that lists colleagues all go on saying they belong. Provisioning
 * is what closes that gap without an admin remembering to.
 *
 * This file is the pure half: parsing the filters and patches an IdP sends,
 * and shaping resources back. The route beside it does the database work.
 * That split is not decoration — SCIM's wire format is fiddly in exactly the
 * ways a unit test is good at pinning, and every one of the functions here
 * was written against a real IdP's actual requests rather than the spec's
 * examples.
 *
 * **Scope: Users, not Groups.** Group push would have to mean something in
 * this product, and the only honest meaning is "a group maps to a workspace
 * role" — which needs an admin UI to declare the mapping before the endpoint
 * can do anything but guess. A `/Groups` endpoint that accepted pushes and
 * silently dropped them would be worse than its absence: the IdP would
 * report success. Users-only is a configuration both Entra and Okta support
 * directly, so this is a smaller feature rather than a broken one.
 */

export const SCIM_USER_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:User";
export const SCIM_LIST_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:ListResponse";
export const SCIM_ERROR_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:Error";
export const SCIM_PATCH_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:PatchOp";

/** A member as SCIM sees them: the account, plus whether they are still in. */
export interface ScimMember {
  userId: string;
  email: string;
  name: string;
  /** False once the membership is gone — SCIM's `active`. */
  active: boolean;
  createdAt: Date;
}

export interface ScimUserResource {
  schemas: string[];
  id: string;
  userName: string;
  name: { formatted: string; givenName?: string; familyName?: string };
  displayName: string;
  emails: { value: string; primary: true; type: "work" }[];
  active: boolean;
  meta: { resourceType: "User"; created: string; location: string };
}

/**
 * A member as a SCIM User resource.
 *
 * `userName` is the email address, deliberately: it is the only identifier
 * this platform and a directory reliably agree on, and B6 P1 already made the
 * IdP a trusted email authority for account linking. A provisioned user who
 * later signs in through SSO therefore lands in the account provisioned for
 * them, rather than in a second one.
 */
export function scimUser(member: ScimMember, baseUrl: string): ScimUserResource {
  const [givenName, ...rest] = member.name.trim().split(/\s+/).filter(Boolean);
  return {
    schemas: [SCIM_USER_SCHEMA],
    id: member.userId,
    userName: member.email,
    name: {
      formatted: member.name,
      ...(givenName ? { givenName } : {}),
      ...(rest.length > 0 ? { familyName: rest.join(" ") } : {}),
    },
    displayName: member.name || member.email,
    emails: [{ value: member.email, primary: true, type: "work" }],
    active: member.active,
    meta: {
      resourceType: "User",
      created: member.createdAt.toISOString(),
      location: `${baseUrl}/Users/${member.userId}`,
    },
  };
}

export interface ScimList {
  schemas: string[];
  totalResults: number;
  startIndex: number;
  itemsPerPage: number;
  Resources: ScimUserResource[];
}

/** A ListResponse, with SCIM's 1-based paging (`startIndex`, not offset). */
export function scimList(
  resources: ScimUserResource[],
  { startIndex, total }: { startIndex: number; total: number },
): ScimList {
  return {
    schemas: [SCIM_LIST_SCHEMA],
    totalResults: total,
    startIndex,
    itemsPerPage: resources.length,
    Resources: resources,
  };
}

export function scimError(status: number, detail: string, scimType?: string) {
  return {
    schemas: [SCIM_ERROR_SCHEMA],
    // The spec says status is a STRING here, which is easy to get wrong and
    // which some clients validate strictly.
    status: String(status),
    ...(scimType ? { scimType } : {}),
    detail,
  };
}

/**
 * The one filter shape provisioning actually uses: `userName eq "…"`.
 *
 * Every IdP's create flow begins by asking whether a user already exists,
 * and every one of them asks it this way. The full filter grammar (`and`,
 * `co`, `pr`, nested paths) exists in the spec and is used by almost nobody
 * for provisioning; implementing a partial parser for it would be worse than
 * refusing, because a filter that is silently misread returns the wrong
 * users and the IdP believes it. So: this shape, or an explicit refusal.
 *
 * Returns null for "no filter" (list everything) and `unsupported` for a
 * filter that was sent but is not this shape — the caller turns that into a
 * 400 with `scimType: invalidFilter`, which is what the spec prescribes.
 */
export function parseUserFilter(
  filter: string | undefined,
): { kind: "all" } | { kind: "userName"; value: string } | { kind: "unsupported" } {
  if (!filter || !filter.trim()) return { kind: "all" };
  // Attribute names are case-insensitive per RFC 7644 §3.4.2.2, and the
  // operator likewise; the value's quoting is not optional.
  const match = /^\s*userName\s+eq\s+"([^"]*)"\s*$/i.exec(filter);
  if (!match) return { kind: "unsupported" };
  return { kind: "userName", value: match[1] ?? "" };
}

/** SCIM paging is 1-based and count may legitimately be 0 ("just the total"). */
export function parsePaging(query: { startIndex?: unknown; count?: unknown }): {
  startIndex: number;
  count: number;
} {
  const rawStart = Number(query.startIndex);
  const rawCount = Number(query.count);
  return {
    startIndex: Number.isFinite(rawStart) && rawStart >= 1 ? Math.floor(rawStart) : 1,
    // Capped: a directory with a five-figure user count should page rather
    // than ask for all of them in one response.
    count: Number.isFinite(rawCount) && rawCount >= 0 ? Math.min(Math.floor(rawCount), 200) : 100,
  };
}

/**
 * What a PATCH asks us to change, reduced to what this product can honour.
 *
 * The overwhelming majority of PATCHes an IdP sends are one operation
 * replacing `active` — that is how both Entra and Okta deprovision, and it
 * is the operation this feature exists for. Name changes come through too.
 * Anything else is ignored rather than refused: a 400 on an attribute we do
 * not store would make an IdP mark the whole sync as failing over a field
 * that was never ours, and the spec explicitly allows a service provider to
 * accept a patch whose effect is partial.
 *
 * `active` accepts the boolean AND the strings, because Entra has sent
 * `"False"` for years and a strict reading here means deprovisioning
 * silently does nothing — the worst possible failure for this feature.
 */
export function readPatch(body: unknown): { active?: boolean; name?: string } {
  const operations = (body as { Operations?: unknown })?.Operations;
  if (!Array.isArray(operations)) return {};
  const result: { active?: boolean; name?: string } = {};
  for (const raw of operations) {
    if (!raw || typeof raw !== "object") continue;
    const operation = raw as { op?: unknown; path?: unknown; value?: unknown };
    const op = typeof operation.op === "string" ? operation.op.toLowerCase() : "";
    if (op !== "replace" && op !== "add") continue;
    const path = typeof operation.path === "string" ? operation.path.toLowerCase() : "";
    // A pathless replace carries an object of attributes — the other shape
    // Entra sends, and the one a path-only reader drops on the floor.
    if (!path && operation.value && typeof operation.value === "object") {
      const value = operation.value as Record<string, unknown>;
      const active = readActive(value.active);
      if (active !== undefined) result.active = active;
      const name = readName(value);
      if (name !== undefined) result.name = name;
      continue;
    }
    if (path === "active") {
      const active = readActive(operation.value);
      if (active !== undefined) result.active = active;
      continue;
    }
    if (path === "displayname" && typeof operation.value === "string")
      result.name = operation.value;
  }
  return result;
}

/** The same attributes from a PUT, which replaces the whole resource. */
export function readReplace(body: unknown): { active?: boolean; name?: string } {
  if (!body || typeof body !== "object") return {};
  const value = body as Record<string, unknown>;
  return {
    active: readActive(value.active),
    name: readName(value),
  };
}

/** Email out of a create body, from either of the two places it can be. */
export function readEmail(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const value = body as { userName?: unknown; emails?: unknown };
  if (typeof value.userName === "string" && value.userName.includes("@"))
    return value.userName.trim().toLowerCase();
  if (Array.isArray(value.emails)) {
    // Primary first, then whatever is there: a directory that sends only one
    // address rarely bothers to mark it primary.
    const entries = value.emails.filter(
      (entry): entry is { value: string; primary?: boolean } =>
        Boolean(entry) && typeof (entry as { value?: unknown }).value === "string",
    );
    const chosen = entries.find((entry) => entry.primary) ?? entries[0];
    if (chosen) return chosen.value.trim().toLowerCase();
  }
  return null;
}

function readActive(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lowered = value.trim().toLowerCase();
    if (lowered === "true") return true;
    if (lowered === "false") return false;
  }
  return undefined;
}

function readName(value: Record<string, unknown>): string | undefined {
  if (typeof value.displayName === "string" && value.displayName.trim())
    return value.displayName.trim();
  const name = value.name;
  if (name && typeof name === "object") {
    const parts = name as { formatted?: unknown; givenName?: unknown; familyName?: unknown };
    if (typeof parts.formatted === "string" && parts.formatted.trim())
      return parts.formatted.trim();
    const joined = [parts.givenName, parts.familyName]
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
      .join(" ");
    if (joined) return joined;
  }
  return undefined;
}

/**
 * What `/ServiceProviderConfig` advertises.
 *
 * Every field here is a promise, so each one is false or absent unless the
 * routes really do it. `patch: true` and `filter` with a small `maxResults`
 * are the two that matter to a provisioning client; `bulk`, `sort` and
 * `etag` are not implemented and say so, which is how a client knows not to
 * try rather than discovering it from a 501 mid-sync.
 */
export function serviceProviderConfig(docsUrl: string) {
  return {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig"],
    documentationUri: docsUrl,
    patch: { supported: true },
    bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
    filter: { supported: true, maxResults: 200 },
    changePassword: { supported: false },
    sort: { supported: false },
    etag: { supported: false },
    authenticationSchemes: [
      {
        type: "oauthbearertoken",
        name: "OAuth Bearer Token",
        description: "A workspace SCIM token, created in the workspace's settings.",
      },
    ],
  };
}
