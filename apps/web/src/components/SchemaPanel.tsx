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
          ...(Object.keys(acl).length > 0 ? { acl } : {}),
        },
      }),
    onSuccess: () => {
      setName("");
      setRequired(false);
      setUnique(false);
      setPattern("");
      setAclWrite("");
      setAclRead("");
      setConfig({});
      void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
    },
  });

  // M53: per-type data-licence override (empty = inherit the app default).
  const setLicence = useMutation({
    mutationFn: (licence: string | null) =>
      api.updateType(workspaceId, appId, table.id, {
        config: { ...table.config, ...(licence ? { licence } : { licence: undefined }) },
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] }),
  });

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
          <p className="mt-1 text-sm text-red-600">{setLicence.error.message}</p>
        )}
      </div>

      <AiSchemaTools workspaceId={workspaceId} appId={appId} table={table} />
    </div>
  );
}
