import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type CapabilityDef, type CapabilityScopeTarget, type CustomRole } from "../api";
import SettingsSection from "./SettingsSection";

const BASE_ROLES = ["viewer", "member", "admin", "owner"] as const;

const SCOPE_LABELS: Record<string, string> = {
  workspace: "Workspace",
  app: "Application",
  data: "Data",
  self: "Own data",
};

/**
 * M56 — named custom roles. A custom role adds extra capabilities on top of a
 * chosen base role (additive; it can never take capabilities away). Assign one
 * to a member in the members list below.
 */
export default function RolesPanel({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const roles = useQuery({
    queryKey: ["workspaces", workspaceId, "roles"],
    queryFn: () => api.customRoles(workspaceId),
  });
  const caps = useQuery({ queryKey: ["capabilities"], queryFn: api.capabilities });
  /**
   * M56 P2 — the apps and tables a grant can be narrowed to. Loaded once for
   * the whole panel: every role editor picks from the same list, and the list
   * is the workspace's, not the role's.
   */
  const scopes = useQuery({
    queryKey: ["workspaces", workspaceId, "capability-scopes"],
    queryFn: () => api.capabilityScopes(workspaceId),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "roles"] });

  const create = useMutation({
    mutationFn: (input: {
      name: string;
      baseRole: string;
      capabilities: string[];
      scopedCapabilities: Record<string, string[]>;
    }) => api.createCustomRole(workspaceId, input),
    onSuccess: () => void invalidate(),
  });
  const update = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Partial<{
        name: string;
        baseRole: string;
        capabilities: string[];
        scopedCapabilities: Record<string, string[]>;
      }>;
    }) => api.updateCustomRole(workspaceId, id, input),
    onSuccess: () => void invalidate(),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteCustomRole(workspaceId, id),
    onSuccess: () => void invalidate(),
  });

  const capList = caps.data ?? [];
  const byScope = capList.reduce<Record<string, CapabilityDef[]>>((acc, cap) => {
    const scope = acc[cap.scope] ?? [];
    scope.push(cap);
    acc[cap.scope] = scope;
    return acc;
  }, {});

  const [draft, setDraft] = useState<{
    name: string;
    baseRole: string;
    capabilities: string[];
    scopedCapabilities: Record<string, string[]>;
  }>({ name: "", baseRole: "member", capabilities: [], scopedCapabilities: {} });
  const [creating, setCreating] = useState(false);

  return (
    <SettingsSection title="Custom roles">
      <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
        A custom role grants extra capabilities on top of a base role. Assign it to a member below
        to give them finer permissions without changing their base role.
      </p>

      <ul className="mb-4 flex flex-col gap-3">
        {(roles.data ?? []).map((role) => (
          <RoleEditor
            key={role.id}
            role={role}
            byScope={byScope}
            capabilities={capList}
            targets={scopes.data ?? []}
            onSave={(input) => update.mutate({ id: role.id, input })}
            onDelete={() => remove.mutate(role.id)}
            saving={update.isPending}
          />
        ))}
        {roles.data && roles.data.length === 0 && (
          <li className="text-sm text-gray-500 dark:text-gray-400">No custom roles yet.</li>
        )}
      </ul>

      {/* Create form. Behind a button rather than always open: the grid below
          is 25 checkboxes plus a scoped-grants editor, and the pre-launch
          sweep found it to be the largest thing on the settings page in every
          workspace that has no custom roles at all — which is nearly all of
          them. Opening it is one click, and it is a click somebody wanting a
          role will make. */}
      {!creating && (
        <button
          className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
          type="button"
          data-testid="new-role"
          onClick={() => setCreating(true)}
        >
          ＋ New role
        </button>
      )}
      {creating && (
        <form
          className="rounded-lg border border-dashed p-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.name.trim()) return;
            create.mutate(draft, {
              onSuccess: () => {
                setDraft({
                  name: "",
                  baseRole: "member",
                  capabilities: [],
                  scopedCapabilities: {},
                });
                setCreating(false);
              },
            });
          }}
        >
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <input
              className="flex-1 rounded-lg border px-3 py-1.5 text-sm"
              placeholder="New role name (e.g. App Manager)"
              value={draft.name}
              onChange={(event) => setDraft((d) => ({ ...d, name: event.target.value }))}
            />
            <label className="flex items-center gap-1 text-sm text-gray-500">
              base
              <select
                className="rounded-lg border px-2 py-1.5"
                value={draft.baseRole}
                onChange={(event) => setDraft((d) => ({ ...d, baseRole: event.target.value }))}
              >
                {BASE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <CapabilityGrid
            byScope={byScope}
            selected={draft.capabilities}
            onToggle={(key) =>
              setDraft((d) => ({
                ...d,
                capabilities: d.capabilities.includes(key)
                  ? d.capabilities.filter((c) => c !== key)
                  : [...d.capabilities, key],
              }))
            }
          />
          <ScopedGrantsEditor
            capabilities={capList}
            targets={scopes.data ?? []}
            workspaceWide={draft.capabilities}
            value={draft.scopedCapabilities}
            onChange={(scopedCapabilities) => setDraft((d) => ({ ...d, scopedCapabilities }))}
          />
          <button
            className="mt-2 rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={create.isPending || !draft.name.trim()}
            type="submit"
          >
            Create role
          </button>
          <button
            className="mt-2 ml-2 text-sm text-gray-500 hover:underline"
            type="button"
            onClick={() => setCreating(false)}
          >
            Cancel
          </button>
          {create.isError && <p className="mt-1 text-xs text-red-600">{create.error.message}</p>}
        </form>
      )}
    </SettingsSection>
  );

  function CapabilityGrid({
    byScope: scopes,
    selected,
    onToggle,
  }: {
    byScope: Record<string, CapabilityDef[]>;
    selected: string[];
    onToggle: (key: string) => void;
  }) {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(scopes).map(([scope, list]) => (
          <div key={scope} className="rounded-lg bg-gray-50 p-2 dark:bg-gray-800/40">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {SCOPE_LABELS[scope] ?? scope}
            </p>
            {list.map((cap) => (
              <label
                key={cap.key}
                className="flex items-start gap-2 py-0.5 text-sm"
                title={cap.description}
              >
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={selected.includes(cap.key)}
                  onChange={() => onToggle(cap.key)}
                />
                <span>{cap.label}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
    );
  }
}

/** One saved custom role, editable in place. */
function RoleEditor({
  role,
  byScope,
  capabilities: capList,
  targets,
  onSave,
  onDelete,
  saving,
}: {
  role: CustomRole;
  byScope: Record<string, CapabilityDef[]>;
  /** Flat capability list, for labelling scoped grants. */
  capabilities: CapabilityDef[];
  targets: CapabilityScopeTarget[];
  onSave: (
    input: Partial<{
      name: string;
      baseRole: string;
      capabilities: string[];
      scopedCapabilities: Record<string, string[]>;
    }>,
  ) => void;
  onDelete: () => void;
  saving: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(role.name);
  const [baseRole, setBaseRole] = useState(role.baseRole);
  const [capabilities, setCapabilities] = useState<string[]>(role.capabilities);
  const [scopedCapabilities, setScopedCapabilities] = useState<Record<string, string[]>>(
    role.scopedCapabilities ?? {},
  );
  const scopedCount = Object.values(role.scopedCapabilities ?? {}).flat().length;

  const toggle = (key: string) =>
    setCapabilities((prev) =>
      prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key],
    );

  return (
    <li className="rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm">
          <span className="font-medium">{role.name}</span>{" "}
          <span className="text-gray-500 dark:text-gray-400">
            (base {role.baseRole}, +{role.capabilities.length} caps
            {scopedCount > 0 ? `, ${scopedCount} scoped` : ""})
          </span>
        </span>
        <span className="flex gap-2">
          <button
            className="rounded border px-2 py-0.5 text-xs"
            type="button"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Close" : "Edit"}
          </button>
          <button
            className="text-xs text-red-600 dark:text-red-400 hover:underline"
            type="button"
            onClick={() => {
              if (window.confirm(`Delete the role "${role.name}"?`)) onDelete();
            }}
          >
            Delete
          </button>
        </span>
      </div>
      {open && (
        <div className="mt-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <input
              className="flex-1 rounded-lg border px-3 py-1.5 text-sm"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <label className="flex items-center gap-1 text-sm text-gray-500">
              base
              <select
                className="rounded-lg border px-2 py-1.5"
                value={baseRole}
                onChange={(event) => setBaseRole(event.target.value)}
              >
                {BASE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(byScope).map(([scope, list]) => (
              <div key={scope} className="rounded-lg bg-gray-50 p-2 dark:bg-gray-800/40">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {SCOPE_LABELS[scope] ?? scope}
                </p>
                {list.map((cap) => (
                  <label
                    key={cap.key}
                    className="flex items-start gap-2 py-0.5 text-sm"
                    title={cap.description}
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={capabilities.includes(cap.key)}
                      onChange={() => toggle(cap.key)}
                    />
                    <span>{cap.label}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
          <ScopedGrantsEditor
            capabilities={capList}
            targets={targets}
            workspaceWide={capabilities}
            value={scopedCapabilities}
            onChange={setScopedCapabilities}
          />
          <button
            className="mt-2 rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={saving}
            type="button"
            onClick={() =>
              onSave({ name: name.trim(), baseRole, capabilities, scopedCapabilities })
            }
          >
            Save changes
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * M56 P2 — grants narrowed to one app or one table.
 *
 * A separate list rather than a third state on each checkbox in the grid
 * above. The grid answers "what does this role add everywhere?"; this answers
 * "and where else, in one place only?" — two different questions, and a
 * tri-state checkbox that meant "yes / no / somewhere, click to find out"
 * would answer neither.
 *
 * A capability already granted workspace-wide is not offered here: scoping is
 * additive, so narrowing something already held everywhere would change
 * nothing and read as if it did.
 */
function ScopedGrantsEditor({
  capabilities,
  targets,
  workspaceWide,
  value,
  onChange,
}: {
  capabilities: CapabilityDef[];
  targets: CapabilityScopeTarget[];
  workspaceWide: string[];
  value: Record<string, string[]>;
  onChange: (next: Record<string, string[]>) => void;
}) {
  const [capability, setCapability] = useState("");
  const [target, setTarget] = useState("");

  const labelOfCapability = (key: string) =>
    capabilities.find((cap) => cap.key === key)?.label ?? key;
  const labelOfTarget = (key: string) => {
    const found = targets.find((entry) => entry.key === key);
    if (!found) return key;
    return found.appName ? `${found.appName} › ${found.label}` : found.label;
  };

  const grantable = capabilities.filter((cap) => !workspaceWide.includes(cap.key));

  const add = () => {
    if (!capability || !target) return;
    const existing = value[target] ?? [];
    if (existing.includes(capability)) return;
    onChange({ ...value, [target]: [...existing, capability] });
    setCapability("");
  };

  const drop = (scopeTarget: string, key: string) => {
    const remaining = (value[scopeTarget] ?? []).filter((entry) => entry !== key);
    const next = { ...value };
    // A scope with nothing left is removed rather than kept as an empty array:
    // the server drops those anyway, and leaving one behind would show an
    // empty row in the list next time the panel loads.
    if (remaining.length > 0) next[scopeTarget] = remaining;
    else delete next[scopeTarget];
    onChange(next);
  };

  const rows = Object.entries(value).filter(([, keys]) => keys.length > 0);

  return (
    <div className="mt-3 rounded-lg border border-dashed p-2" data-testid="scoped-grants">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        In one place only
      </p>
      <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
        The same capabilities, limited to a single app or table — "edit the schema of this app, and
        nothing else". Still additive: a limit says where a grant applies, never what the base role
        already allows.
      </p>
      {rows.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1 text-sm">
          {rows.map(([scopeTarget, keys]) => (
            <li key={scopeTarget} className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium">{labelOfTarget(scopeTarget)}</span>
              {keys.map((key) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs dark:bg-indigo-950/40"
                >
                  {labelOfCapability(key)}
                  <button
                    type="button"
                    className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400"
                    title={`Remove ${labelOfCapability(key)} from ${labelOfTarget(scopeTarget)}`}
                    onClick={() => drop(scopeTarget, key)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
      {targets.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          This workspace has no apps yet, so there is nowhere to narrow a grant to.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <select
            className="rounded border px-2 py-1"
            aria-label="Capability to limit"
            value={capability}
            onChange={(event) => setCapability(event.target.value)}
          >
            <option value="">capability…</option>
            {grantable.map((cap) => (
              <option key={cap.key} value={cap.key}>
                {cap.label}
              </option>
            ))}
          </select>
          <span className="text-gray-500 dark:text-gray-400">in</span>
          <select
            className="rounded border px-2 py-1"
            aria-label="Where the capability applies"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          >
            <option value="">where…</option>
            {targets.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.appName ? `${entry.appName} › ${entry.label}` : entry.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="rounded-lg border px-2 py-1 text-xs disabled:opacity-50"
            disabled={!capability || !target}
            onClick={add}
          >
            Add limit
          </button>
        </div>
      )}
    </div>
  );
}
