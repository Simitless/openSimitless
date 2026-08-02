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
];

const OWNER: readonly string[] = [
  ...ADMIN,
  "workspace.delete",
  "workspace.billing",
  "workspace.selling",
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
