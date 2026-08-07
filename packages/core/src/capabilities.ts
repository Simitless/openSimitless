/**
 * M56 — Capability registry (Option A: additive capability grants).
 *
 * The 4 built-in workspace roles (viewer < member < admin < owner) remain the
 * floor. Each role grants a fixed set of capabilities. A workspace may define
 * named **custom roles** that ADD capabilities on top of a chosen base role —
 * effective capabilities are always a superset of the base role's, never a
 * reduction. This keeps the model non-breaking: a member with no custom role
 * behaves exactly as before.
 *
 * This registry is shared: the server enforces it, the web renders labels.
 */

export const ROLES = ["viewer", "member", "admin", "owner"] as const;
export type Role = (typeof ROLES)[number];

/** Every capability the platform can check. `commercial` ones are declared here
 * so the UI can label them, but they are only enforced/exposed when the closed
 * commercial layer is present (billing / selling live in the Commercial repo). */
export interface CapabilityDef {
  key: string;
  /** Grouping for the admin UI. */
  scope: "workspace" | "app" | "data" | "self";
  label: string;
  description: string;
  /** 🔒 Only meaningful with the commercial layer; hidden in the open UI. */
  commercial?: boolean;
}

export const CAPABILITIES = [
  // Workspace scope
  {
    key: "workspace.view",
    scope: "workspace",
    label: "View workspace",
    description: "See the workspace, its apps and members.",
  },
  {
    key: "workspace.edit",
    scope: "workspace",
    label: "Edit workspace",
    description: "Change the workspace profile and settings.",
  },
  {
    key: "workspace.manageMembers",
    scope: "workspace",
    label: "Manage members & rights",
    description: "Invite, remove and change the roles of members.",
  },
  {
    key: "workspace.createApp",
    scope: "workspace",
    label: "Create apps",
    description: "Create new applications in the workspace.",
  },
  {
    key: "workspace.delete",
    scope: "workspace",
    label: "Delete workspace",
    description: "Permanently delete the whole workspace.",
  },
  {
    key: "workspace.billing",
    scope: "workspace",
    label: "Manage billing",
    description: "View and change billing and the subscription.",
    commercial: true,
  },
  {
    key: "workspace.selling",
    scope: "workspace",
    label: "Manage selling",
    description: "Configure resale of apps and revenue.",
    commercial: true,
  },

  // App scope
  {
    key: "app.edit",
    scope: "app",
    label: "Edit app settings",
    description: "Rename, brand and configure an application.",
  },
  {
    key: "app.delete",
    scope: "app",
    label: "Delete app",
    description: "Delete an application and its data.",
  },
  /**
   * M56 P2 — the capabilities the P1 sweep left as bare role checks.
   *
   * P1 migrated a representative handful of guards and left the rest on
   * `requireRole`, which a custom role can never satisfy: a workspace could
   * define an "App Manager" with `app.edit` and that person still could not
   * touch connectors, backups, AI settings or SMTP. The feature shipped a
   * promise the guards did not keep. Each key below gets a role floor matching
   * the rank that guarded it before, so nobody's access changes — the only new
   * thing is that a custom role can now grant it.
   */
  {
    key: "app.lock",
    scope: "app",
    label: "Lock & certify app",
    description: "Freeze an app's configuration, and unlock it again (M41).",
  },
  {
    key: "app.audit",
    scope: "app",
    label: "Download audit bundle",
    description: "Export the certification bundle an auditor asks for.",
  },
  {
    key: "app.smtp",
    scope: "app",
    label: "Configure app email",
    description: "Set the app's own SMTP server and send test mail through it.",
  },
  {
    key: "portal.manage",
    scope: "app",
    label: "Manage the portal",
    description: "Configure external end-user access and the portal's visibility rules.",
  },
  {
    key: "connector.manage",
    scope: "workspace",
    label: "Manage connectors",
    description: "Create and configure external data sources, and run their syncs.",
  },
  {
    key: "backup.manage",
    scope: "workspace",
    label: "Manage backups",
    description: "Take, list and restore workspace backups.",
  },
  {
    key: "ai.configure",
    scope: "workspace",
    label: "Configure AI",
    description: "Set the workspace's AI provider, key and budgets.",
  },
  {
    key: "page.share",
    scope: "data",
    label: "Share pages publicly",
    description: "Publish a notebook page to a public link, and revoke it.",
  },
  {
    key: "schema.edit",
    scope: "app",
    label: "Edit schema",
    description: "Add, edit and remove tables, fields and their settings.",
  },
  {
    key: "dashboard.edit",
    scope: "app",
    label: "Edit dashboards",
    description: "Create and edit dashboards and graphs.",
  },
  {
    key: "workflow.edit",
    scope: "app",
    label: "Edit automations",
    description: "Create and edit workflows and automations.",
  },
  {
    key: "wizard.start",
    scope: "app",
    label: "Start guided wizards",
    description: "Start and resume a guided wizard run.",
  },
  {
    key: "wizard.cancel",
    scope: "app",
    label: "Cancel guided wizards",
    description: "Cancel an active guided wizard run.",
  },

  // Data scope
  {
    key: "data.view",
    scope: "data",
    label: "View records",
    description: "Read records in the app's tables.",
  },
  { key: "data.create", scope: "data", label: "Create records", description: "Add new records." },
  {
    key: "data.edit",
    scope: "data",
    label: "Edit records",
    description: "Modify existing records.",
  },
  { key: "data.delete", scope: "data", label: "Delete records", description: "Delete records." },
  {
    key: "data.import",
    scope: "data",
    label: "Import data",
    description: "Bulk-import records (CSV, connectors).",
  },
  {
    key: "data.export",
    scope: "data",
    label: "Export data",
    description: "Export records and app definitions.",
  },
] as const satisfies readonly CapabilityDef[];

export type CapabilityKey = (typeof CAPABILITIES)[number]["key"];

/** All capability keys, for validation. */
export const CAPABILITY_KEYS: readonly string[] = CAPABILITIES.map((c) => c.key);

/** Capabilities available to configure in the open platform UI (hides 🔒 ones). */
export const OPEN_CAPABILITIES = CAPABILITIES.filter((c) => !("commercial" in c && c.commercial));

// --- Role floors ---------------------------------------------------------

const VIEWER: readonly string[] = ["workspace.view", "data.view", "data.export"];

const MEMBER: readonly string[] = [
  ...VIEWER,
  "data.create",
  "data.edit",
  "data.delete",
  "data.import",
  "wizard.start",
  "wizard.cancel",
  // Guarded by requireRole("member") before M56 P2.
  "page.share",
];

const ADMIN: readonly string[] = [
  ...MEMBER,
  "workspace.edit",
  "workspace.manageMembers",
  "workspace.createApp",
  "app.edit",
  "app.delete",
  "schema.edit",
  "dashboard.edit",
  "workflow.edit",
  // M56 P2: all guarded by requireRole("admin") before the sweep, so the floor
  // is admin and nobody's access changes.
  "app.audit",
  "app.smtp",
  "portal.manage",
  "connector.manage",
  "backup.manage",
  "ai.configure",
];

const OWNER: readonly string[] = [
  ...ADMIN,
  "workspace.delete",
  "workspace.billing",
  "workspace.selling",
  // Locking an app is what makes its certificate mean something, so it stayed
  // owner-only in M41 and stays owner-only here: an admin floor would quietly
  // widen who can freeze — and unfreeze — a certified configuration.
  "app.lock",
];

/** The fixed capability floor granted by each built-in role. */
export const ROLE_CAPABILITIES: Record<Role, readonly string[]> = {
  viewer: VIEWER,
  member: MEMBER,
  admin: ADMIN,
  owner: OWNER,
};

function rank(role: string | undefined): number {
  const index = ROLES.indexOf(role as Role);
  return index === -1 ? ROLES.indexOf("member") : index;
}

export function roleAtLeast(role: string | undefined, minimum: Role): boolean {
  return rank(role) >= ROLES.indexOf(minimum);
}

/** Normalise an unknown role string to a built-in role (pre-M18 rows). */
export function normaliseRole(role: string | undefined): Role {
  const index = ROLES.indexOf(role as Role);
  return index === -1 ? "member" : (role as Role);
}

/**
 * Effective capabilities for a member: the base role's floor, plus any extra
 * capabilities the assigned custom role grants (additive — never removes).
 */
export function effectiveCapabilities(
  role: string | undefined,
  customGrants?: readonly string[] | null,
): Set<string> {
  const set = new Set<string>(ROLE_CAPABILITIES[normaliseRole(role)]);
  for (const grant of customGrants ?? []) {
    if (CAPABILITY_KEYS.includes(grant)) set.add(grant);
  }
  return set;
}

// --- Scoped grants (M56 P2) ----------------------------------------------

/**
 * M56 P2 — a capability granted **only inside one app or one table**.
 *
 * Legacy had per-type rights panels, and the shape people actually want is
 * narrow: "edit the schema of the CRM app, nothing else", "delete records in
 * Invoices but not in Payroll". A workspace-wide grant is the wrong tool for
 * that — it is all-or-nothing across everything the workspace will ever hold.
 *
 * Scoped grants stay **additive**, like every other grant in this model. They
 * only ever add a capability inside their scope; they can never take one away
 * from the role floor, so a scope can narrow what a *custom role* adds but
 * never what a *built-in role* already allows. A workspace that wants a member
 * kept out of a table uses the type ACL, which is the mechanism for removal;
 * this one is for handing out a power in one place without handing it out
 * everywhere.
 */
export type ScopeKind = "app" | "type";

/** The key a scoped grant is filed under: `app:<id>` / `type:<id>`. */
export function scopeKey(kind: ScopeKind, id: string): string {
  return `${kind}:${id}`;
}

/** Read a scope key back, or null when it is not one. Ids never contain ":". */
export function parseScopeKey(key: string): { kind: ScopeKind; id: string } | null {
  const separator = key.indexOf(":");
  if (separator === -1) return null;
  const kind = key.slice(0, separator);
  const id = key.slice(separator + 1);
  if (kind !== "app" && kind !== "type") return null;
  if (id === "" || id.length > 128 || id.includes(":")) return null;
  return { kind, id };
}

/** `{ "app:<id>": ["schema.edit"], "type:<id>": ["data.delete"] }`. */
export type ScopedGrants = Record<string, string[]>;

/**
 * Drop everything that is not a scope key mapped to known capabilities.
 *
 * This value is stored as JSONB and travels through app imports and backups,
 * so it is read back as untrusted: an unknown capability key must not become
 * grantable by being written into the column, and a malformed scope must not
 * become a wildcard by failing to parse.
 */
export function normaliseScopedGrants(raw: unknown): ScopedGrants {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ScopedGrants = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!parseScopeKey(key) || !Array.isArray(value)) continue;
    const keys = value.filter(
      (entry): entry is string => typeof entry === "string" && CAPABILITY_KEYS.includes(entry),
    );
    if (keys.length > 0) out[key] = [...new Set(keys)];
  }
  return out;
}

/** What a route is about: the app it names, and the types it names. */
export interface CapabilityScope {
  appId?: string | null;
  /**
   * Every type the route names. More than one because a grant on a *table*
   * has to cover its fields: editing a field is editing that table's schema,
   * and a rights panel that said otherwise would be lying about what it
   * granted. The caller resolves the parent and passes both.
   */
  typeIds?: readonly (string | null | undefined)[];
}

/** The capabilities a role's scoped grants add for this particular route. */
export function scopedCapabilities(raw: unknown, scope: CapabilityScope): Set<string> {
  const grants = normaliseScopedGrants(raw);
  const set = new Set<string>();
  const wanted = new Set<string>();
  if (scope.appId) wanted.add(scopeKey("app", scope.appId));
  for (const typeId of scope.typeIds ?? []) if (typeId) wanted.add(scopeKey("type", typeId));
  for (const key of wanted) for (const grant of grants[key] ?? []) set.add(grant);
  return set;
}

/**
 * Every capability a custom role hands out *anywhere*, scoped or not.
 *
 * Used by the privilege-escalation check when a role is created or assigned:
 * you cannot grant what you do not hold, and "only in one app" is still
 * granting it. Narrowing the scope must not become a way around that.
 */
export function allGrantedCapabilities(
  capabilities: readonly string[] | null | undefined,
  scoped: unknown,
): string[] {
  const set = new Set<string>(capabilities ?? []);
  for (const keys of Object.values(normaliseScopedGrants(scoped))) {
    for (const key of keys) set.add(key);
  }
  return [...set];
}
