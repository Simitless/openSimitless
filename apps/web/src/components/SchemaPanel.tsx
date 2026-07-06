import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type TypeNode } from "../api";
import { clientRegistry } from "../plugins";

/**
 * Minimal schema designer: fields of one table (root object type).
 * The legacy platform supports arbitrarily nested type trees; nesting and
 * display variants (kanban, calendar, …) arrive with the views milestone.
 */
export default function SchemaPanel({
  workspaceId,
  appId,
  table,
  fields,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
}) {
  const queryClient = useQueryClient();
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });

  const [name, setName] = useState("");
  const [kind, setKind] = useState("text");
  const [required, setRequired] = useState(false);
  const [config, setConfig] = useState<Record<string, unknown>>({});

  const ConfigEditor = clientRegistry.getFieldType(kind)?.ConfigEditor;

  const addField = useMutation({
    mutationFn: () =>
      api.createType(workspaceId, appId, {
        parentId: table.id,
        kind,
        name: name.trim(),
        config: { ...config, ...(required ? { required: true } : {}) },
      }),
    onSuccess: () => {
      setName("");
      setRequired(false);
      setConfig({});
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
          <ConfigEditor config={config} onChange={setConfig} />
        </div>
      )}
      {addField.isError && <p className="mt-2 text-sm text-red-600">{addField.error.message}</p>}
    </div>
  );
}
