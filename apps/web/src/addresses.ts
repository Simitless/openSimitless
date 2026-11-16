/**
 * Addresses a person can read — `/w/acme/a/crm/t/projects` — over a router
 * that keeps speaking typed ids.
 *
 * The typed id (docs/IDS.md) is the right name for a thing everywhere a
 * machine handles it: API paths, tokens, logs, an agent's tool call. It is the
 * wrong thing to show a person in the address bar, where three of them make a
 * hundred and thirty characters nobody can read back, recognise in a history
 * list or tell apart in a chat message. Workspaces and applications have
 * carried an editable slug since the schema was first mapped from legacy; no
 * URL ever used it.
 *
 * So there are two spellings of every address under `/w/`:
 *
 * - the **internal** one, in ids, which is what routes match, what every
 *   `<Link>` and `navigate()` in the app passes, and what the API is called
 *   with — none of that changed;
 * - the **public** one, in names, which is what the address bar shows.
 *
 * The router's `rewrite` option translates between them at the single point
 * where the router meets the browser's history, so a page never sees a slug
 * and no link had to learn about them.
 *
 * ## The translation needs to know the names
 *
 * It is synchronous — the router asks for it in the middle of committing a
 * navigation — so it reads from a registry that the API client fills as a side
 * effect of the lists the app fetches anyway (`rememberWorkspaces` and
 * friends, called from `api.ts`). Two consequences, both handled elsewhere:
 *
 * - An id the registry has not met yet goes out **as an id**. The address is
 *   still correct, only not yet pretty; `canonicalAddress` is what the router
 *   re-applies once the name is known.
 * - A name the registry has not met yet — a pasted link, a reload — comes in
 *   **as a name**, and the route would receive `acme` where it expects
 *   `ws_…`. `unresolvedRefs` reports that, and `AddressGate` (router.tsx)
 *   fetches what is needed before any page renders.
 *
 * ## Ids always work
 *
 * An address written in ids is accepted forever, whatever the thing is called
 * now. That is what lets the server keep minting links without knowing a
 * slug, and it is the answer to "what happens to a shared link when somebody
 * renames the table": the readable one is a convenience that follows the
 * name, the id one is permanent.
 *
 * ## Tables and dashboards have no stored slug
 *
 * Theirs is derived from the name (`slugsFor`). Storing one would need a
 * column, a uniqueness rule, a rename history and an editor, to serve a name
 * the reader already chose once. The cost is the one above: rename a table
 * and its readable address changes with it.
 *
 * ## The public addresses too
 *
 * `/open/{workspace}/{application}` and `/portal/{workspace}/{application}`
 * are the links a maker hands to people outside the workspace — on a poster,
 * in an email signature, read out over the phone. They were two typed ids,
 * sixty characters nobody could say. They translate the same way (B92), with
 * one difference in where the names come from: a visitor has no list of
 * workspaces to learn them from, so they are learned one address at a time
 * from a public lookup (`rememberPublicApp`), which only ever answers for an
 * app that is already public.
 */

/** `ws_` + 26 Crockford base32 characters — see packages/core/src/ids.ts. */
const ID_SUFFIX = "[0-9a-hjkmnp-tv-z]{26}";
const ID_PATTERNS = {
  workspace: new RegExp(`^ws_${ID_SUFFIX}$`),
  application: new RegExp(`^app_${ID_SUFFIX}$`),
  table: new RegExp(`^typ_${ID_SUFFIX}$`),
  dashboard: new RegExp(`^dsh_${ID_SUFFIX}$`),
} as const;

type Kind = keyof typeof ID_PATTERNS;

function isIdOf(kind: Kind, value: string): boolean {
  return ID_PATTERNS[kind].test(value);
}

/**
 * A name as a path segment.
 *
 * Letters and digits of any script survive: a table called `Проекты` or
 * `顧客` deserves an address as much as one called `Projects`, and browsers
 * show such a segment as written. Accents are folded (`Café` → `cafe`)
 * because that is what people type. Never contains `_`, which is what keeps
 * a slug from ever being mistaken for a typed id.
 */
export function addressSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

/**
 * One slug per item, unique within the list.
 *
 * Two tables called "Notes" become `notes` and `notes-2`, in list order — the
 * order the API returns, which is the order the reader sees. A name with
 * nothing sluggable in it (`"—"`, an emoji) gets no slug at all and keeps its
 * id in the address, which is always valid.
 */
export function slugsFor(items: readonly { id: string; name: string }[]): Map<string, string> {
  const taken = new Set<string>();
  const result = new Map<string, string>();
  for (const item of items) {
    const base = addressSlug(item.name);
    if (!base) continue;
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    taken.add(slug);
    result.set(item.id, slug);
  }
  return result;
}

/** Both directions of one scope's names. */
class Names {
  private toSlug = new Map<string, string>();
  private toId = new Map<string, string>();
  // Names learned one at a time rather than as a list (a public address).
  // Kept apart so that the next list to arrive — which is the whole truth
  // about what *this account* can see, and replaces the maps above — does not
  // forget somebody else's open app in the middle of a visit to it.
  private keptSlug = new Map<string, string>();
  private keptId = new Map<string, string>();

  /** Replace the whole scope: a rename must not leave the old name resolving. */
  replace(pairs: Iterable<[id: string, slug: string]>): void {
    this.toSlug = new Map();
    this.toId = new Map();
    for (const [id, slug] of pairs) {
      // First come, first named. Two things sharing a slug should not exist
      // (the server numbers them apart on create) but rows older than that
      // rule do, and an address that could mean either is worse than one of
      // them keeping its id.
      if (this.toId.has(slug)) continue;
      this.toSlug.set(id, slug);
      this.toId.set(slug, id);
    }
  }

  /** A second name for an id — a previous slug, which still finds it. */
  alias(slug: string, id: string): void {
    if (!this.toId.has(slug)) this.toId.set(slug, id);
  }

  /** One name, learned on its own. `typed` is what the address said, if not the current slug. */
  learn(id: string, slug: string, typed?: string): void {
    this.keptSlug.set(id, slug);
    this.keptId.set(slug, id);
    if (typed && typed !== id) this.keptId.set(typed, id);
  }

  slugOf(id: string): string | undefined {
    return this.toSlug.get(id) ?? this.keptSlug.get(id);
  }

  idOf(slug: string): string | undefined {
    return this.toId.get(slug) ?? this.keptId.get(slug);
  }

  forget(): void {
    this.replace([]);
    this.keptSlug = new Map();
    this.keptId = new Map();
  }
}

const workspaceNames = new Names();
const scoped = {
  application: new Map<string, Names>(), // by workspace id
  table: new Map<string, Names>(), // by application id
  dashboard: new Map<string, Names>(), // by application id
};

function scopeOf(kind: keyof typeof scoped, parentId: string): Names {
  let names = scoped[kind].get(parentId);
  if (!names) {
    names = new Names();
    scoped[kind].set(parentId, names);
  }
  return names;
}

const listeners = new Set<() => void>();

/** Told whenever a name is learned, so the address bar can catch up. */
export function onAddressesLearned(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function announce(): void {
  for (const listener of listeners) listener();
}

interface Slugged {
  id: string;
  slug: string;
  pastSlugs?: string[];
}

export function rememberWorkspaces(list: readonly Slugged[]): void {
  workspaceNames.replace(list.map((item) => [item.id, item.slug]));
  for (const item of list)
    for (const old of item.pastSlugs ?? []) workspaceNames.alias(old, item.id);
  announce();
}

export function rememberApplications(workspaceId: string, list: readonly Slugged[]): void {
  const names = scopeOf("application", workspaceId);
  names.replace(list.map((item) => [item.id, item.slug]));
  for (const item of list) for (const old of item.pastSlugs ?? []) names.alias(old, item.id);
  announce();
}

/** `tables` is the app's top-level tables, in the order the API lists them. */
export function rememberTables(
  applicationId: string,
  tables: readonly { id: string; name: string }[],
): void {
  scopeOf("table", applicationId).replace(slugsFor(tables));
  announce();
}

export function rememberDashboards(
  applicationId: string,
  dashboards: readonly { id: string; name: string }[],
): void {
  scopeOf("dashboard", applicationId).replace(slugsFor(dashboards));
  announce();
}

export interface PublicApp {
  workspaceId: string;
  workspaceSlug: string;
  appId: string;
  appSlug: string;
}

/**
 * One public app's names, from the public lookup. `typed` is the pair the
 * address was written with, which may be a previous slug of either.
 */
export function rememberPublicApp(
  found: PublicApp,
  typed?: { workspaceRef: string; appRef: string },
): void {
  workspaceNames.learn(found.workspaceId, found.workspaceSlug, typed?.workspaceRef);
  scopeOf("application", found.workspaceId).learn(found.appId, found.appSlug, typed?.appRef);
  announce();
}

/** Test seam: the registry is module state. */
export function forgetAddresses(): void {
  workspaceNames.forget();
  for (const map of Object.values(scoped)) map.clear();
}

/** The public surfaces whose address is `/{surface}/{workspace}/{application}`. */
const PUBLIC_SURFACES = new Set(["open", "portal"]);

/** Whether a path is one this module translates at all. */
function addressed(pathname: string): boolean {
  return (
    pathname.startsWith("/w/") || pathname.startsWith("/open/") || pathname.startsWith("/portal/")
  );
}

/**
 * The workspace and app a public address names, as written — or null if the
 * path is not a public address. What the router hands the public lookup.
 */
export function publicRefs(pathname: string): { workspaceRef: string; appRef: string } | null {
  const segments = split(pathname);
  if (!PUBLIC_SURFACES.has(segments[0] ?? "") || segments.length < 3) return null;
  return { workspaceRef: segments[1]!, appRef: segments[2]! };
}

/**
 * The segments of a path that name something, and what kind of thing.
 *
 * `/w/{workspace}/a/{application}/t/{table}/…`,
 * `/w/{workspace}/a/{application}/dashboards/{dashboard}`, and the public
 * `/open/{workspace}/{application}` and `/portal/{workspace}/{application}`.
 * Everything else — `/settings`, `/workflows`, `/pages/{id}`, the record id
 * after `/e/`, `/legal` — passes through untouched.
 */
function refSlots(segments: readonly string[]): { index: number; kind: Kind }[] {
  if (PUBLIC_SURFACES.has(segments[0] ?? "") && segments.length >= 3) {
    return [
      { index: 1, kind: "workspace" },
      { index: 2, kind: "application" },
    ];
  }
  if (segments[0] !== "w" || segments.length < 2) return [];
  const slots: { index: number; kind: Kind }[] = [{ index: 1, kind: "workspace" }];
  if (segments[2] !== "a" || segments.length < 4) return slots;
  slots.push({ index: 3, kind: "application" });
  if (segments.length < 6) return slots;
  if (segments[4] === "t") slots.push({ index: 5, kind: "table" });
  else if (segments[4] === "dashboards") slots.push({ index: 5, kind: "dashboard" });
  return slots;
}

function split(pathname: string): string[] {
  return pathname.split("/").filter(Boolean).map(safeDecode);
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // a stray `%` is somebody's typo, not a reason to throw mid-navigation
  }
}

function join(segments: readonly string[], original: string): string {
  const path = `/${segments.map(encodeURIComponent).join("/")}`;
  return original.endsWith("/") && original !== "/" ? `${path}/` : path;
}

function namesFor(kind: Kind, parentId: string | undefined): Names | undefined {
  if (kind === "workspace") return workspaceNames;
  return parentId ? scoped[kind].get(parentId) : undefined;
}

/**
 * Walk the named segments left to right, translating each with `translate`.
 *
 * Left to right because each scope hangs off the id of the one before it: an
 * application's names are known per workspace, a table's per application. A
 * segment that cannot be translated is left as it is and the walk goes on —
 * with no parent id, so nothing below it translates either.
 */
function translate(pathname: string, direction: "toIds" | "toSlugs"): string {
  if (!addressed(pathname)) return pathname;
  const segments = split(pathname);
  const slots = refSlots(segments);
  let changed = false;
  let workspaceId: string | undefined;
  let applicationId: string | undefined;
  for (const { index, kind } of slots) {
    const value = segments[index]!;
    const parentId = kind === "application" ? workspaceId : applicationId;
    const names = namesFor(kind, parentId);
    const id = isIdOf(kind, value) ? value : names?.idOf(value);
    if (kind === "workspace") workspaceId = id;
    if (kind === "application") applicationId = id;
    const next = direction === "toIds" ? id : id ? names?.slugOf(id) : undefined;
    if (next !== undefined && next !== value) {
      segments[index] = next;
      changed = true;
    }
  }
  return changed ? join(segments, pathname) : pathname;
}

/** What the address bar shows for an internal path. Ids not yet known stay ids. */
export function toPublicPath(pathname: string): string {
  return translate(pathname, "toSlugs");
}

/** What the router matches for an address. Names not yet known stay names. */
export function toInternalPath(pathname: string): string {
  return translate(pathname, "toIds");
}

/**
 * The address this one *should* be, given what is known now — or null if it
 * already is. Covers both ways of being behind: an id whose name has since
 * been learned, and a previous slug that now has a current one.
 */
export function canonicalAddress(pathname: string): string | null {
  const canonical = toPublicPath(toInternalPath(pathname));
  return canonical === pathname ? null : canonical;
}

export interface UnresolvedRef {
  kind: Kind;
  /** The name as written in the address. */
  ref: string;
  /** The ids already resolved to its left; a workspace has none. */
  workspaceId?: string;
  applicationId?: string;
}

/**
 * The first named segment of an internal path that is still a name.
 *
 * Only the first: resolving it is what makes the next one resolvable, so the
 * caller fetches, lets the registry learn, and asks again.
 */
export function firstUnresolvedRef(internalPath: string): UnresolvedRef | null {
  if (!addressed(internalPath)) return null;
  const segments = split(internalPath);
  let workspaceId: string | undefined;
  let applicationId: string | undefined;
  for (const { index, kind } of refSlots(segments)) {
    const value = segments[index]!;
    if (!isIdOf(kind, value)) return { kind, ref: value, workspaceId, applicationId };
    if (kind === "workspace") workspaceId = value;
    if (kind === "application") applicationId = value;
  }
  return null;
}
