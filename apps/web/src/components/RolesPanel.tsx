import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type CapabilityDef, type CustomRole } from "../api";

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

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "roles"] });

  const create = useMutation({
    mutationFn: (input: { name: string; baseRole: string; capabilities: string[] }) =>
      api.createCustomRole(workspaceId, input),
    onSuccess: () => void invalidate(),
  });
  const update = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Partial<{ name: string; baseRole: string; capabilities: string[] }>;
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
  }>({ name: "", baseRole: "member", capabilities: [] });

  return (
    <section className="mt-6 rounded-lg border p-4">
      <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Custom roles
      </h3>
      <p className="mb-3 text-xs text-gray-400">
        A custom role grants extra capabilities on top of a base role. Assign it to a member below
        to give them finer permissions without changing their base role.
      </p>

      <ul className="mb-4 flex flex-col gap-3">
        {(roles.data ?? []).map((role) => (
          <RoleEditor
            key={role.id}
            role={role}
            byScope={byScope}
            onSave={(input) => update.mutate({ id: role.id, input })}
            onDelete={() => remove.mutate(role.id)}
            saving={update.isPending}
          />
        ))}
        {roles.data && roles.data.length === 0 && (
          <li className="text-sm text-gray-400">No custom roles yet.</li>
        )}
      </ul>

      {/* Create form */}
      <form
        className="rounded-lg border border-dashed p-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.name.trim()) return;
          create.mutate(draft, {
            onSuccess: () => setDraft({ name: "", baseRole: "member", capabilities: [] }),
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
        <button
          className="mt-2 rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={create.isPending || !draft.name.trim()}
          type="submit"
        >
          Create role
        </button>
        {create.isError && <p className="mt-1 text-xs text-red-600">{create.error.message}</p>}
      </form>
    </section>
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
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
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
  onSave,
  onDelete,
  saving,
}: {
  role: CustomRole;
  byScope: Record<string, CapabilityDef[]>;
  onSave: (input: Partial<{ name: string; baseRole: string; capabilities: string[] }>) => void;
  onDelete: () => void;
  saving: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(role.name);
  const [baseRole, setBaseRole] = useState(role.baseRole);
  const [capabilities, setCapabilities] = useState<string[]>(role.capabilities);

  const toggle = (key: string) =>
    setCapabilities((prev) =>
      prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key],
    );

  return (
    <li className="rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm">
          <span className="font-medium">{role.name}</span>{" "}
          <span className="text-gray-400">
            (base {role.baseRole}, +{role.capabilities.length} caps)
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
            className="text-xs text-red-500 hover:underline"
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
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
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
          <button
            className="mt-2 rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={saving}
            type="button"
            onClick={() => onSave({ name: name.trim(), baseRole, capabilities })}
          >
            Save changes
          </button>
        </div>
      )}
    </li>
  );
}
