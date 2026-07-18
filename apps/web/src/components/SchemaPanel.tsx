import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type TypeNode } from "../api";
import { clientRegistry } from "../plugins";
import AiSchemaTools from "./AiSchemaTools";
import { LicencePicker } from "./LicenceControls";

/**
 * Schema designer for one table: its fields and its nested sub-tables.
 * Relation ConfigEditors receive the available tables through a transient
 * `_tables` config key (stripped before saving).
 */
export default function SchemaPanel({
  workspaceId,
  appId,
  table,
  fields,
  subTables = [],
  allTables = [],
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  /** Nested object nodes under this table. */
  subTables?: TypeNode[];
  /** Every table in the app (relation targets). */
  allTables?: { id: string; name: string }[];
}) {
  const queryClient = useQueryClient();
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });

  const [name, setName] = useState("");
  const [kind, setKind] = useState("text");
  const [required, setRequired] = useState(false);
  const [unique, setUnique] = useState(false);
  const [pattern, setPattern] = useState("");
  const [defaultValue, setDefaultValue] = useState("");
  const [aclWrite, setAclWrite] = useState("");
  const [aclRead, setAclRead] = useState("");
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [subTableName, setSubTableName] = useState("");

  // Per-field permissions (legacy fieldLocker): minimum role, empty = everyone.
  const acl = {
    ...(aclWrite ? { write: aclWrite } : {}),
    ...(aclRead ? { read: aclRead } : {}),
  };

  const ConfigEditor = clientRegistry.getFieldType(kind)?.ConfigEditor;

  const addField = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, {
        parentId: table.id,
        kind,
        name: name.trim(),
        config: {
          ...config,
          ...(required ? { required: true } : {}),
          ...(unique ? { unique: true } : {}),
          ...(pattern.trim() ? { pattern: pattern.trim() } : {}),
          ...(defaultValue.trim() ? { defaultValue: defaultValue.trim() } : {}),
          ...(Object.keys(acl).length > 0 ? { acl } : {}),
        },
      }),
    onSuccess: () => {
      setName("");
      setRequired(false);
      setUnique(false);
      setPattern("");
      setDefaultValue("");
      setAclWrite("");
      setAclRead("");
      setConfig({});
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    },
  });

  // M53: per-type config patches (licence, ACL override, display colour).
  const patchTypeConfig = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      api.updateType(workspaceId, appId, table.id, {
        config: { ...table.config, ...patch },
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] }),
  });
  const setLicence = {
    mutate: (licence: string | null) =>
      patchTypeConfig.mutate({ licence: licence ?? undefined }),
    isError: patchTypeConfig.isError,
    error: patchTypeConfig.error,
  };
  const typeAcl = (table.config.acl ?? {}) as { read?: string; write?: string };
  const setTypeAcl = (key: "read" | "write", role: string) => {
    const next = { ...typeAcl, ...(role ? { [key]: role } : {}) };
    if (!role) delete next[key];
    patchTypeConfig.mutate({ acl: Object.keys(next).length > 0 ? next : undefined });
  };
  const rowLevel = (table.config.rowLevel ?? {}) as { read?: boolean; write?: boolean };
  const setRowLevel = (key: "read" | "write", on: boolean) => {
    const next = { ...rowLevel, [key]: on };
    if (!on) delete next[key];
    patchTypeConfig.mutate({ rowLevel: Object.keys(next).length > 0 ? next : undefined });
  };

  const addSubTable = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, {
        parentId: table.id,
        kind: "object",
        name: subTableName.trim(),
      }),
    onSuccess: () => {
      setSubTableName("");
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    },
  });

  return (
    <div className="rounded-lg border p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
        Fields of {table.name}
      </h3>
      <ul className="mb-4 flex flex-wrap gap-2">
        {fields.map((field) => (
          <li key={field.id} className="rounded-full bg-gray-100 px-3 py-1 text-sm">
            {field.name}
            <span className="ml-1 text-gray-400">({field.kind})</span>
            {field.config.required === true && <span className="ml-1 text-red-500">*</span>}
            {field.config.unique === true && (
              <span className="ml-1 text-blue-500" title="unique values">
                ⭑
              </span>
            )}
            {typeof field.config.pattern === "string" && field.config.pattern !== "" && (
              <span className="ml-1 text-gray-400" title={`pattern: ${String(field.config.pattern)}`}>
                ⁓
              </span>
            )}
            {Boolean(field.config.acl) && (
              <span className="ml-1" title="role-restricted field">
                🔒
              </span>
            )}
          </li>
        ))}
        {fields.length === 0 && <li className="text-sm text-gray-400">No fields yet.</li>}
      </ul>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) addField.mutate();
        }}
      >
        <input
          className="rounded-lg border px-3 py-1.5"
          placeholder="Field name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <select
          className="rounded-lg border px-2 py-1.5"
          value={kind}
          onChange={(event) => {
            setKind(event.target.value);
            setConfig({});
          }}
        >
          {(fieldTypes.data ?? []).map((fieldType) => (
            <option key={fieldType.kind} value={fieldType.kind}>
              {fieldType.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={required}
            onChange={(event) => setRequired(event.target.checked)}
          />
          required
        </label>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={unique}
            onChange={(event) => setUnique(event.target.checked)}
          />
          unique
        </label>
        <input
          className="w-32 rounded-lg border px-2 py-1.5 text-sm"
          placeholder="pattern (regex)"
          title="Values must match this regular expression"
          value={pattern}
          onChange={(event) => setPattern(event.target.value)}
        />
        <input
          className="w-28 rounded-lg border px-2 py-1.5 text-sm"
          placeholder="default"
          title="Pre-fills new records"
          value={defaultValue}
          onChange={(event) => setDefaultValue(event.target.value)}
        />
        <label className="flex items-center gap-1 text-sm text-gray-500">
          editable by
          <select
            className="rounded-lg border px-2 py-1.5"
            value={aclWrite}
            onChange={(event) => setAclWrite(event.target.value)}
          >
            <option value="">everyone</option>
            <option value="admin">admins</option>
            <option value="owner">owners</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-sm text-gray-500">
          visible to
          <select
            className="rounded-lg border px-2 py-1.5"
            value={aclRead}
            onChange={(event) => setAclRead(event.target.value)}
          >
            <option value="">everyone</option>
            <option value="admin">admins</option>
            <option value="owner">owners</option>
          </select>
        </label>
        <button
          className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={addField.isPending}
          type="submit"
        >
          Add field
        </button>
      </form>
      {ConfigEditor && (
        <div className="mt-2 max-w-sm">
          <ConfigEditor
            config={{ ...config, _tables: allTables }}
            onChange={(next) => {
              const { _tables, ...rest } = next;
              void _tables;
              setConfig(rest);
            }}
          />
        </div>
      )}
      {addField.isError && <p className="mt-2 text-sm text-red-600">{addField.error.message}</p>}

      <div className="mt-4 border-t pt-3">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
          Sub-tables
        </h4>
        <ul className="mb-2 flex flex-wrap gap-2">
          {subTables.map((subTable) => (
            <li key={subTable.id} className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-800">
              {subTable.name}
            </li>
          ))}
          {subTables.length === 0 && (
            <li className="text-sm text-gray-400">None — records of a sub-table live inside a parent record.</li>
          )}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (subTableName.trim()) addSubTable.mutate();
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5 text-sm"
            placeholder="New sub-table name"
            value={subTableName}
            onChange={(event) => setSubTableName(event.target.value)}
          />
          <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
            Add sub-table
          </button>
        </form>
      </div>

      <div className="mt-4 border-t pt-3">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
          Type permissions &amp; display
        </h4>
        <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
          <label className="flex items-center gap-1">
            viewable by
            <select
              className="rounded-lg border px-2 py-1.5"
              value={typeAcl.read ?? ""}
              onChange={(event) => setTypeAcl("read", event.target.value)}
            >
              <option value="">everyone</option>
              <option value="admin">admins</option>
              <option value="owner">owners</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            editable by
            <select
              className="rounded-lg border px-2 py-1.5"
              value={typeAcl.write ?? ""}
              onChange={(event) => setTypeAcl("write", event.target.value)}
            >
              <option value="">everyone</option>
              <option value="admin">admins</option>
              <option value="owner">owners</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            colour
            <input
              type="color"
              className="h-7 w-10 rounded border"
              value={(table.config.color as string | undefined) ?? "#6b7280"}
              onChange={(event) => patchTypeConfig.mutate({ color: event.target.value })}
            />
            {table.config.color != null && (
              <button
                type="button"
                className="text-xs hover:underline"
                onClick={() => patchTypeConfig.mutate({ color: undefined })}
              >
                reset
              </button>
            )}
          </label>
          <label className="flex items-center gap-1">
            page size
            <input
              type="number"
              min={1}
              max={200}
              className="w-20 rounded-lg border px-2 py-1.5"
              placeholder="50"
              defaultValue={(table.config.pageSize as number | undefined) ?? ""}
              onBlur={(event) => {
                const n = Number(event.target.value);
                patchTypeConfig.mutate({ pageSize: n >= 1 && n <= 200 ? n : undefined });
              }}
            />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-500">
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={rowLevel.read === true}
              onChange={(event) => setRowLevel("read", event.target.checked)}
            />
            members see only their own records
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={rowLevel.write === true}
              onChange={(event) => setRowLevel("write", event.target.checked)}
            />
            members edit only their own records
          </label>
          <label className="flex items-center gap-1" title="External portal users can submit + see their own records here (M48)">
            <input
              type="checkbox"
              checked={table.config.portal === true}
              onChange={(event) => patchTypeConfig.mutate({ portal: event.target.checked || undefined })}
            />
            portal-visible (external users)
          </label>
        </div>
        <p className="mt-1 text-xs text-gray-400">
          Overrides app-level access for this table's records; the colour tints its title.
          Own-records limits apply to members and viewers; admins always see everything.
        </p>
      </div>

      <div className="mt-4 border-t pt-3">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
          Data licence
        </h4>
        <label className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
          Override for this table
          <LicencePicker
            value={(table.config.licence as string | undefined) ?? null}
            onChange={(id) => setLicence.mutate(id)}
            allowInherit
            inheritLabel="— inherit app default —"
          />
        </label>
        {setLicence.isError && (
          <p className="mt-1 text-sm text-red-600">{setLicence.error?.message}</p>
        )}
      </div>

      <AiSchemaTools workspaceId={workspaceId} appId={appId} table={table} />
    </div>
  );
}
