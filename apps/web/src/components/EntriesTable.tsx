import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import type { FieldCellContext, FieldInputContext } from "@simitless/plugin-sdk/client";
import { api, ApiError, type Entry, type EntryFilter, type TypeNode } from "../api";
import { buildCellContext, buildInputContext } from "../fieldContext";
import { clientRegistry } from "../plugins";
import BulkBar from "./BulkBar";
import LockableField from "./LockableField";
import { useEntryFieldLocks } from "../useEntryFieldLocks";

function FieldCell({
  field,
  value,
  context,
}: {
  field: TypeNode;
  value: unknown;
  context?: FieldCellContext;
}) {
  const fieldType = clientRegistry.getFieldType(field.kind);
  if (!fieldType) return <span className="text-gray-400">({field.kind})</span>;
  const Cell = fieldType.Cell;
  return <Cell value={value} config={field.config} context={context} />;
}

function FieldInput({
  field,
  value,
  onChange,
  autoFocus,
  context,
}: {
  field: TypeNode;
  value: unknown;
  onChange: (value: unknown) => void;
  autoFocus?: boolean;
  context?: FieldInputContext;
}) {
  const fieldType = clientRegistry.getFieldType(field.kind);
  if (!fieldType) return <span className="text-gray-400">unsupported: {field.kind}</span>;
  const Input = fieldType.Input;
  return (
    <Input
      value={value}
      onChange={onChange}
      config={field.config}
      autoFocus={autoFocus}
      context={context}
    />
  );
}

function EntryEditorRow({
  fields,
  initial,
  pending,
  error,
  onSave,
  onCancel,
  context,
  lockScope,
}: {
  fields: TypeNode[];
  initial: Record<string, unknown>;
  pending: boolean;
  error: Error | null;
  onSave: (data: Record<string, unknown>) => void;
  onCancel: () => void;
  context?: FieldInputContext;
  /** Editing an existing row → per-field locks (legacy fieldLocker). */
  lockScope?: { workspaceId: string; appId: string; entryId: string };
}) {
  const [data, setData] = useState<Record<string, unknown>>(initial);
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : [];
  const fieldLocks = useEntryFieldLocks(
    lockScope?.workspaceId ?? "",
    lockScope?.appId ?? "",
    lockScope?.entryId ?? null,
  );

  return (
    <tr className="bg-blue-50/50">
      <td className="px-3 py-2" />
      {fields.map((field, index) => {
        const fieldError = fieldErrors.find((candidate) => candidate.fieldId === field.id);
        const input = (
          <FieldInput
            field={field}
            value={data[field.id]}
            autoFocus={index === 0}
            context={context}
            onChange={(value) =>
              setData((previous) => {
                const next = { ...previous };
                if (value === null || value === undefined) delete next[field.id];
                else next[field.id] = value;
                return next;
              })
            }
          />
        );
        return (
          <td key={field.id} className="px-3 py-2 align-top">
            {lockScope ? (
              <LockableField
                fieldId={field.id}
                holderId={fieldLocks.locks[field.id]}
                holderName={fieldLocks.nameOf(fieldLocks.locks[field.id] ?? "")}
                myId={fieldLocks.myId}
                acquire={fieldLocks.acquire}
                release={fieldLocks.release}
              >
                {input}
              </LockableField>
            ) : (
              input
            )}
            {fieldError && <p className="mt-1 text-xs text-red-600">{fieldError.message}</p>}
          </td>
        );
      })}
      <td className="whitespace-nowrap px-3 py-2">
        <button
          className="mr-2 rounded bg-blue-600 px-3 py-1 text-sm text-white disabled:opacity-50"
          disabled={pending}
          type="button"
          onClick={() => onSave(data)}
        >
          Save
        </button>
        <button className="text-sm text-gray-500 hover:underline" type="button" onClick={onCancel}>
          Cancel
        </button>
        {error && fieldErrors.length === 0 && (
          <p className="mt-1 text-xs text-red-600">{error.message}</p>
        )}
      </td>
    </tr>
  );
}

export default function EntriesTable({
  workspaceId,
  appId,
  table,
  fields,
  filters = [],
  parentId,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  filters?: EntryFilter[];
  /** Scope to children of this entry (sub-table mode). */
  parentId?: string;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState("");

  const pageSize = (table.config?.pageSize as number | undefined) || undefined;
  const resolved = useQuery({
    queryKey: ["entries", workspaceId, appId, table.id, query, JSON.stringify(filters), parentId, pageSize],
    queryFn: () =>
      api.entriesResolved(workspaceId, appId, table.id, query || undefined, filters, parentId, pageSize),
  });
  const entries = { data: resolved.data?.entries };
  const cellContext = buildCellContext(resolved.data?.refs, resolved.data?.users);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId, table.id] });

  const inputContext: FieldInputContext = buildInputContext(workspaceId, appId);

  const create = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.createEntry(workspaceId, appId, { typeId: table.id, parentId, data }),
    onSuccess: () => {
      setAdding(false);
      void invalidate();
    },
  });

  const update = useMutation({
    mutationFn: ({ entryId, data }: { entryId: string; data: Record<string, unknown> }) =>
      api.updateEntry(workspaceId, appId, entryId, data),
    onSuccess: () => {
      setEditingId(null);
      void invalidate();
    },
  });

  const remove = useMutation({
    mutationFn: (entryId: string) => api.deleteEntry(workspaceId, appId, entryId),
    onSuccess: () => void invalidate(),
  });

  if (fields.length === 0) {
    return <p className="text-sm text-gray-400">Add a field above to start entering data.</p>;
  }

  // Group-by (client-side over the loaded page): a readable key per row, then
  // a stable sort so rows of the same group are contiguous.
  const groupKeyOf = (entry: Entry): string => {
    const raw = entry.data[groupBy];
    if (raw == null || raw === "") return "—";
    if (Array.isArray(raw)) return raw.map((v) => String(v)).join(", ") || "—";
    // Resolve relation/user references to their labels when available.
    const label = resolved.data?.refs?.[String(raw)] ?? resolved.data?.users?.[String(raw)];
    return label ?? String(raw);
  };
  const orderedEntries = groupBy
    ? [...(entries.data ?? [])].sort((a, b) => groupKeyOf(a).localeCompare(groupKeyOf(b)))
    : (entries.data ?? []);
  const colSpan = fields.length + 2;
  // Entry ids that start a new group → the header label to show above them.
  const groupHeaders: Record<string, string> = {};
  if (groupBy) {
    let last: string | null = null;
    for (const entry of orderedEntries) {
      const key = groupKeyOf(entry);
      if (key !== last) {
        groupHeaders[entry.id] = key;
        last = key;
      }
    }
  }

  return (
    <div>
      {selected.length > 0 && (
        <BulkBar
          workspaceId={workspaceId}
          appId={appId}
          tableId={table.id}
          fields={fields}
          selected={selected}
          rows={(resolved.data?.entries ?? []).filter((entry) => selected.includes(entry.id))}
          onDone={() => setSelected([])}
          inputContext={inputContext}
        />
      )}
      <div className="mb-3 flex items-center justify-between gap-2">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(search.trim());
          }}
        >
          <input
            className="rounded-lg border px-3 py-1.5"
            placeholder="Search…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button className="rounded-lg border px-3 py-1.5 text-sm" type="submit">
            Search
          </button>
          <select
            className="rounded-lg border px-2 py-1.5 text-sm text-gray-600"
            title="Group rows by a field"
            value={groupBy}
            onChange={(event) => setGroupBy(event.target.value)}
          >
            <option value="">No grouping</option>
            {fields.map((field) => (
              <option key={field.id} value={field.id}>
                Group by {field.name}
              </option>
            ))}
          </select>
        </form>
        <button
          className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white"
          type="button"
          onClick={() => {
            create.reset();
            setAdding(true);
          }}
        >
          New entry
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="w-8 px-3 py-2">
                <input
                  type="checkbox"
                  checked={selected.length > 0 && selected.length === (entries.data?.length ?? 0)}
                  onChange={(event) =>
                    setSelected(event.target.checked ? (entries.data ?? []).map((e) => e.id) : [])
                  }
                />
              </th>
              {fields.map((field) => (
                <th key={field.id} className="px-3 py-2 font-medium">
                  {field.name}
                  {field.config.required === true && <span className="text-red-500">*</span>}
                </th>
              ))}
              <th className="w-40 px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {adding && (
              <EntryEditorRow
                context={inputContext}
                fields={fields}
                initial={{}}
                pending={create.isPending}
                error={create.error}
                onSave={(data) => create.mutate(data)}
                onCancel={() => setAdding(false)}
              />
            )}
            {orderedEntries.map((entry: Entry) => (
              <Fragment key={entry.id}>
                {groupHeaders[entry.id] !== undefined && (
                  <tr className="bg-gray-100 dark:bg-gray-800">
                    <td
                      className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500"
                      colSpan={colSpan}
                    >
                      {groupHeaders[entry.id]}
                    </td>
                  </tr>
                )}
                {editingId === entry.id ? (
                <EntryEditorRow
                context={inputContext}
                  fields={fields}
                  initial={entry.data}
                  pending={update.isPending}
                  error={update.error}
                  onSave={(data) => update.mutate({ entryId: entry.id, data })}
                  onCancel={() => setEditingId(null)}
                  lockScope={{ workspaceId, appId, entryId: entry.id }}
                />
              ) : (
                <tr className="hover:bg-gray-50">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selected.includes(entry.id)}
                      onChange={(event) =>
                        setSelected((previous) =>
                          event.target.checked
                            ? [...previous, entry.id]
                            : previous.filter((id) => id !== entry.id),
                        )
                      }
                    />
                  </td>
                  {fields.map((field) => (
                    <td key={field.id} className="px-3 py-2">
                      <FieldCell field={field} value={entry.data[field.id]} context={cellContext} />
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <Link
                      className="mr-3 text-sm text-blue-600 hover:underline"
                      to="/w/$workspaceId/a/$appId/e/$entryId"
                      params={{ workspaceId, appId, entryId: entry.id }}
                    >
                      Open
                    </Link>
                    <button
                      className="mr-3 text-sm text-blue-600 hover:underline"
                      type="button"
                      onClick={() => {
                        update.reset();
                        setEditingId(entry.id);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="text-sm text-red-500 hover:underline"
                      type="button"
                      onClick={() => remove.mutate(entry.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
                )}
              </Fragment>
            ))}
            {entries.data?.length === 0 && !adding && (
              <tr>
                <td className="px-3 py-4 text-gray-400" colSpan={fields.length + 2}>
                  {query ? `No results for “${query}”.` : "No entries yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
