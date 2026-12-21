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
 *
 * ## On a custom domain, the part the domain already says is left out
 *
 * `apps.acme.com` is Acme's own name for one workspace, and `crm.acme.com`
 * may be its name for one app (B109). Under either, `/w/acme/a/crm/…`
 * repeats what the host has just said, so the public spelling drops it
 * (B121): `apps.acme.com/a/crm/t/customers`, `crm.acme.com/t/customers`.
 * Same place in the code, same rule — the router still matches the full
 * internal path, and the host's prefix is put back on the way in.
 *
 * The markers stay: `/t/customers`, never `/customers`. A bare name at the
 * root would share a namespace with the product's own pages, and a table
 * called "Account" or an app called "Templates" is not far-fetched. With the
 * marker, the first segment of a short address is always one of a handful of
 * fixed words (`HOST_ADDRESS_HEADS`), none of which is a page.
 *
 * Only addresses *inside* what the host names are shortened. On an app's
 * domain the workspace's settings are still `/w/acme/settings` — reachable,
 * and plainly somewhere else.
 *
 * The public pages follow the same rule (B122): `crm.acme.com/open` and
 * `crm.acme.com/portal` on the app's domain, `apps.acme.com/open/crm` on the
 * workspace's. Here the word in front is not new — `/open/…` is a page of
 * the product on every host — so a short public address is told from a long
 * one by its length: the long one always has a workspace *and* an app after
 * the word, the short one never has both.
 *
 * The long spelling keeps working on the custom host, as ids do everywhere.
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
  /**
   * B156 — the origin the page lives on now, when it was asked for from the
   * platform's own host and the deployment has a domain for public apps.
   */
  appsOrigin?: string | null;
}

/**
 * B156 — the link to an app's public page that a maker hands out: on the
 * workspace's host on the apps domain where the deployment has one, with
 * the short address it gives there, and on this host otherwise.
 */
export function publicPageUrl(
  surface: "open" | "portal",
  workspaceId: string,
  appId: string,
  appsOrigin: string | null | undefined,
  here: string,
): string {
  const path = toPublicPath(`/${surface}/${workspaceId}/${appId}`);
  if (!appsOrigin) return `${here}${path}`;
  // The app's name if it is known yet, else its id: last either way.
  const app = path.split("/").filter(Boolean).at(-1) ?? appId;
  return `${appsOrigin}/${surface}/${app}`;
}

/**
 * B156 — where a long public address on the platform's host has moved: the
 * workspace's host on the apps domain, with the short address it gives
 * there (`/open/crm/…`) and everything after the app kept. Null when the
 * page stays where it is.
 *
 * The server says it with a crawler's 301 (routes/seo.ts). A browser is
 * served the web app on these paths, so the web app says it instead.
 */
export function movedPublicAddress(
  pathname: string,
  found: PublicApp,
  here: string,
): string | null {
  if (!found.appsOrigin || found.appsOrigin === here) return null;
  const segments = pathname.split("/").filter(Boolean);
  if (!PUBLIC_SURFACES.has(segments[0] ?? "") || segments.length < 3) return null;
  const rest = segments
    .slice(3)
    .map((segment) => `/${segment}`)
    .join("");
  return `${found.appsOrigin}/${segments[0]}/${encodeURIComponent(found.appSlug)}${rest}`;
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

/** What the host is somebody's own name for: a workspace, or one app in it. */
export interface HostScope {
  workspaceId: string;
  appId: string | null;
}

// `undefined` is "nobody has asked yet", which is not the same as `null`,
// "asked, and this is the platform's own host". Before the answer a short
// address cannot be told from one that does not exist, and the router holds
// the page back for exactly that case (`mayBeHostAddress`).
let hostScope: HostScope | null | undefined;

/** What this host points at, from the domain lookup (`hostTarget.ts`). */
export function rememberHost(scope: HostScope | null): void {
  const next = scope ? { workspaceId: scope.workspaceId, appId: scope.appId } : null;
  const same =
    hostScope !== undefined &&
    hostScope?.workspaceId === next?.workspaceId &&
    hostScope?.appId === next?.appId;
  hostScope = next;
  // The bar may be showing a long address that can now be the short one.
  if (!same) announce();
}

/**
 * The first segment of every address a custom domain shortens, by what the
 * domain names. `/w/{workspace}/settings` on the workspace's domain is
 * `/settings`; `/w/{workspace}/a/{app}/t/…` on the app's is `/t/…`.
 *
 * A closed list, not "whatever follows the prefix", because the way in has
 * to recognise a short address by its first word alone — and must not take
 * `/account` or `/terms` for one. A route added under `/w/` without being
 * added here keeps its long address, which works; `addresses.test.ts` reads
 * the router's paths and fails until the list and the routes agree.
 */
export const HOST_ADDRESS_HEADS = {
  workspace: ["a", "settings"],
  application: ["t", "dashboards", "workflows", "pages"],
} as const;

const WORKSPACE_HEADS: ReadonlySet<string> = new Set(HOST_ADDRESS_HEADS.workspace);
const APPLICATION_HEADS: ReadonlySet<string> = new Set(HOST_ADDRESS_HEADS.application);

/**
 * Whether an address could be a short one — on some custom domain, not
 * necessarily this one. True for nothing the product serves on its own host,
 * so "ask what this host is before deciding the page does not exist" costs a
 * request only where the answer would otherwise have been "not found".
 */
export function mayBeHostAddress(pathname: string): boolean {
  const segments = split(pathname);
  const head = segments[0];
  if (head === undefined) return false;
  // `/open`, `/open/crm`: too short to be the long public address, which no
  // host serves with fewer than a workspace and an app.
  if (PUBLIC_SURFACES.has(head)) return segments.length <= 2;
  return WORKSPACE_HEADS.has(head) || APPLICATION_HEADS.has(head);
}

/** Test seam: the registry is module state. */
export function forgetAddresses(): void {
  workspaceNames.forget();
  for (const map of Object.values(scoped)) map.clear();
  hostScope = undefined;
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

/** The id a workspace or application segment stands for, as far as is known. */
function workspaceIdOf(ref: string): string | undefined {
  return isIdOf("workspace", ref) ? ref : workspaceNames.idOf(ref);
}
function applicationIdOf(workspaceId: string, ref: string): string | undefined {
  return isIdOf("application", ref) ? ref : scoped.application.get(workspaceId)?.idOf(ref);
}

/**
 * The run of segments this host makes redundant in an internal path — where
 * it starts and how long it is — or null for anything the host does not name
 * or that has no short spelling.
 *
 * Under `/w/` it is the prefix: 2 segments on the workspace's domain, 4 on an
 * app's. On a public page it is what follows the word: the workspace on the
 * workspace's domain, the workspace and the app on the app's.
 *
 * Decided on ids, whichever way the path was written, so `/w/acme/…` and
 * `/w/ws_…/…` are shortened alike — and a workspace whose name is not known
 * yet is simply not shortened until it is.
 */
function hostRedundancy(segments: readonly string[]): { from: number; count: number } | null {
  if (!hostScope || segments.length < 2) return null;
  const head = segments[0]!;
  const isPublic = PUBLIC_SURFACES.has(head);
  if (head !== "w" && !isPublic) return null;
  if (workspaceIdOf(segments[1]!) !== hostScope.workspaceId) return null;
  const { workspaceId, appId } = hostScope;

  if (isPublic) {
    if (segments.length < 3) return null;
    if (!appId) {
      // `/open/crm/legal` would be three segments, the length of the long
      // address `/open/{workspace}/{app}`; reading it back would be a guess.
      // The legal page keeps its long address on a workspace's domain.
      return segments.length === 3 ? { from: 1, count: 1 } : null;
    }
    if (applicationIdOf(workspaceId, segments[2]!) !== appId) return null;
    const tail = segments.slice(3);
    const hasShort = tail.length === 0 || (tail.length === 1 && isPublicTail(head, tail[0]!));
    return hasShort ? { from: 1, count: 2 } : null;
  }

  if (!appId) {
    return segments.length === 2 || WORKSPACE_HEADS.has(segments[2]!)
      ? { from: 0, count: 2 }
      : null;
  }
  if (segments[2] !== "a" || segments.length < 4) return null;
  if (applicationIdOf(workspaceId, segments[3]!) !== appId) return null;
  return segments.length === 4 || APPLICATION_HEADS.has(segments[4]!)
    ? { from: 0, count: 4 }
    : null;
}

/**
 * The one page under a public address: `/open/{workspace}/{app}/legal`. On an
 * app's domain it is `/open/legal`, which cannot be mistaken for an app
 * called "legal" — that host names one app and there is nowhere for a second
 * name to go.
 */
function isPublicTail(surface: string, segment: string): boolean {
  return surface === "open" && segment === "legal";
}

/**
 * The page this host is the name of — the workspace's, or the app's — as an
 * internal path; null on the platform's own host, or before anybody asked.
 *
 * Its address on the host is `/`. That is also where the front door is
 * (B109), and the two cannot be different pages behind one address: the
 * router reads every address back from the bar, so a front door at `/` that
 * sent a member on to a page whose address is `/` would be sent there again,
 * for ever. So `/` *is* this page, and the shell asks the front door's
 * question — is this visitor better served by the public page? — when it is
 * about to show it (router.tsx).
 */
export function hostHomePath(): string | null {
  if (!hostScope) return null;
  const { workspaceId, appId } = hostScope;
  return appId ? `/w/${workspaceId}/a/${appId}` : `/w/${workspaceId}`;
}

/** A short address on this host, with what the host stands for put back. */
function lengthen(pathname: string): string {
  if (!hostScope) return pathname;
  const segments = split(pathname);
  const head = segments[0];
  if (head === undefined) return hostHomePath() ?? pathname;
  const { workspaceId, appId } = hostScope;
  if (PUBLIC_SURFACES.has(head)) {
    const rest = segments.slice(1);
    if (appId) {
      // `/open`, `/portal`, `/open/legal` — and nothing else of that length.
      const short = rest.length === 0 || (rest.length === 1 && isPublicTail(head, rest[0]!));
      return short ? join([head, workspaceId, appId, ...rest], pathname) : pathname;
    }
    // `/open/crm`, `/portal/crm`: exactly the app, by name or by id.
    return rest.length === 1 ? join([head, workspaceId, rest[0]!], pathname) : pathname;
  }
  if (!(appId ? APPLICATION_HEADS : WORKSPACE_HEADS).has(head)) return pathname;
  const prefix = appId ? ["w", workspaceId, "a", appId] : ["w", workspaceId];
  return join([...prefix, ...segments], pathname);
}

/**
 * What the address bar shows for an internal path. Ids not yet known stay
 * ids; on a custom domain, what the domain already names is left out.
 */
export function toPublicPath(pathname: string): string {
  const named = translate(pathname, "toSlugs");
  const redundant = hostRedundancy(split(pathname));
  if (!redundant) return named;
  // Translating changes what a segment says, never how many there are.
  const segments = split(named);
  const rest = [
    ...segments.slice(0, redundant.from),
    ...segments.slice(redundant.from + redundant.count),
  ];
  return rest.length === 0 ? "/" : join(rest, named);
}

/**
 * Whether an internal path already has a name for something in it. Not the
 * same question as "is the public spelling different" once a host can drop
 * segments: on a workspace's domain `/open/ws_…/app_…` is shown as
 * `/open/app_…` before anybody has learned what the app is called.
 */
export function hasNamesFor(pathname: string): boolean {
  return translate(pathname, "toSlugs") !== pathname;
}

/** What the router matches for an address. Names not yet known stay names. */
export function toInternalPath(pathname: string): string {
  return translate(lengthen(pathname), "toIds");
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
