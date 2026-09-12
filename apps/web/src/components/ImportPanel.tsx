import { HelpTip } from "@simitless/plugin-sdk/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, type ImportResult, type TypeNode } from "../api";
import { mostSimilar } from "../fuzzyMatch";
import { useT } from "../i18n";
import { clientRegistry } from "../plugins";

type ColumnOption = { decimalComma?: boolean; dateFormat?: "dmy" | "mdy"; split?: string };

const NUMERIC_KINDS = new Set(["number", "money", "slider", "rating", "duration", "order"]);
const DATE_KINDS = new Set(["date", "datetime"]);
const LIST_KINDS = new Set(["tags", "categoriestags", "multinamedselect", "userstags"]);

/**
 * File import: parse in the browser via the chosen `ImporterPlugin` (CSV,
 * Excel, …), map columns to fields, bulk insert. `kind` picks which
 * registered importer parses the file — everything downstream of `parse()`
 * is format-agnostic (M44 Phase 3).
 */
export default function ImportPanel({
  workspaceId,
  appId,
  table,
  fields,
  kind,
  onDone,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  kind: string;
  onDone: () => void;
}) {
  const t = useT();
  const importer = clientRegistry.getImporter(kind);
  const [header, setHeader] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [columns, setColumns] = useState<(string | null)[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  // B19: per-column converter settings, aligned with `columns`.
  const [columnOptions, setColumnOptions] = useState<(ColumnOption | null)[]>([]);
  // B19 nested-table import: which CSV column names the parent, or one parent.
  const [parentColumn, setParentColumn] = useState<number | "">("");
  const [parentQuery, setParentQuery] = useState("");
  const [parentId, setParentId] = useState<string | null>(null);
  const isNested = table.parentId !== null;

  const parentCandidates = useQuery({
    queryKey: ["import-parent", workspaceId, table.parentId, parentQuery],
    queryFn: () => api.entriesLookup(workspaceId, appId, table.parentId!, parentQuery),
    enabled: isNested && parentColumn === "" && parentQuery.trim().length > 0,
  });

  const setOption = (index: number, patch: Partial<ColumnOption> | null) =>
    setColumnOptions((previous) => {
      const next = [...previous];
      next[index] = patch === null ? null : { ...(next[index] ?? {}), ...patch };
      if (next[index] && Object.values(next[index]!).every((v) => !v)) next[index] = null;
      return next;
    });

  const doImport = useMutation({
    mutationFn: () =>
      api.importRows(workspaceId, appId, {
        typeId: table.id,
        columns,
        rows,
        ...(columnOptions.some(Boolean) ? { columnOptions } : {}),
        ...(isNested && parentColumn !== "" ? { parentColumn: Number(parentColumn) } : {}),
        ...(isNested && parentColumn === "" && parentId ? { parentId } : {}),
      }),
    onSuccess: (imported) => setResult(imported),
  });

  const aiStatus = useQuery({
    queryKey: ["ai", workspaceId],
    queryFn: () => api.aiStatus(workspaceId),
  });
  const suggestMapping = useMutation({
    mutationFn: () => api.aiCsvMapping(workspaceId, appId, table.id, header, rows.slice(0, 3)),
    onSuccess: (proposal) => setColumns(proposal.columns),
  });

  const parseFile = async (file: File) => {
    if (!importer) return;
    const { header: first, rows: rest } = await importer.parse(file);
    if (first.length === 0 && rest.length === 0) return;
    setHeader(first);
    setRows(rest);
    // Pre-map columns to fields: exact name match first, then fuzzy
    // (legacy likeliness.js Levenshtein) so "E-mail address" finds
    // "Email". Each field maps at most once — exact wins over fuzzy.
    const taken = new Set<string>();
    const exact = first.map((columnName) => {
      const match = fields.find(
        (field) => field.name.toLowerCase() === columnName.trim().toLowerCase(),
      );
      if (match && !taken.has(match.id)) {
        taken.add(match.id);
        return match.id;
      }
      return null;
    });
    setColumns(
      exact.map((mapped, index) => {
        if (mapped) return mapped;
        const candidates = fields.filter((field) => !taken.has(field.id));
        const fuzzy = mostSimilar(first[index] ?? "", candidates, (field) => field.name);
        if (fuzzy) taken.add(fuzzy.id);
        return fuzzy?.id ?? null;
      }),
    );
    setColumnOptions(first.map(() => null));
    setParentColumn("");
    setParentId(null);
    setResult(null);
  };

  if (!importer) return null;

  return (
    <div className="mb-4 rounded-lg border bg-amber-50/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Import {importer.label} into {table.name}
        </h3>
        <button className="text-sm text-gray-500 hover:underline" type="button" onClick={onDone}>
          Close
        </button>
      </div>

      <input
        type="file"
        accept={importer.accept}
        className="mb-3 text-sm"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) parseFile(file);
        }}
      />

      {header.length > 0 && (
        <>
          <div className="mb-3 overflow-x-auto">
            <table className="text-sm">
              <thead>
                <tr>
                  {header.map((columnName, index) => (
                    <th key={index} className="px-2 py-1 text-left font-normal">
                      <div className="text-xs text-gray-500 dark:text-gray-400">{columnName}</div>
                      <select
                        className="mt-1 rounded border px-1 py-0.5"
                        value={columns[index] ?? ""}
                        onChange={(event) =>
                          setColumns((previous) =>
                            previous.map((column, i) =>
                              i === index ? event.target.value || null : column,
                            ),
                          )
                        }
                      >
                        <option value="">(skip)</option>
                        {fields.map((field) => (
                          <option key={field.id} value={field.id}>
                            {field.name}
                          </option>
                        ))}
                      </select>
                      {(() => {
                        // B19: converter settings per mapped column.
                        const kind = fields.find((field) => field.id === columns[index])?.kind;
                        if (!kind) return null;
                        const option = columnOptions[index] ?? {};
                        if (NUMERIC_KINDS.has(kind))
                          return (
                            <span className="mt-1 flex items-center gap-1">
                              <label className="flex items-center gap-1 text-xs font-normal text-gray-500">
                                <input
                                  type="checkbox"
                                  checked={option.decimalComma === true}
                                  onChange={(event) =>
                                    setOption(index, {
                                      decimalComma: event.target.checked || undefined,
                                    })
                                  }
                                />
                                1.234,56
                              </label>
                              <HelpTip label="Help about comma decimals">
                                Read this column's numbers with the comma as decimal separator, so
                                “1 234,56” imports as 1234.56.
                              </HelpTip>
                            </span>
                          );
                        if (DATE_KINDS.has(kind))
                          return (
                            <select
                              className="mt-1 rounded border px-1 py-0.5 text-xs font-normal text-gray-500"
                              title="Date format in this column"
                              value={option.dateFormat ?? ""}
                              onChange={(event) =>
                                setOption(index, {
                                  dateFormat: (event.target.value ||
                                    undefined) as ColumnOption["dateFormat"],
                                })
                              }
                            >
                              <option value="">ISO (2026-12-31)</option>
                              <option value="dmy">D/M/Y (31/12/2026)</option>
                              <option value="mdy">M/D/Y (12/31/2026)</option>
                            </select>
                          );
                        if (LIST_KINDS.has(kind))
                          return (
                            <span className="mt-1 flex items-center gap-1">
                              <input
                                className="w-16 rounded border px-1 py-0.5 text-xs font-normal"
                                placeholder="sep: ,"
                                aria-label="List separator for this column"
                                value={option.split ?? ""}
                                onChange={(event) =>
                                  setOption(index, { split: event.target.value || undefined })
                                }
                              />
                              <HelpTip label="Help about the list separator">
                                What separates the items inside one cell of this column. Blank
                                accepts a comma or a semicolon.
                              </HelpTip>
                            </span>
                          );
                        return null;
                      })()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-gray-500">
                {rows.slice(0, 3).map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {header.map((_, columnIndex) => (
                      <td key={columnIndex} className="max-w-40 truncate px-2 py-0.5">
                        {row[columnIndex]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {isNested && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                Parent record:
                <HelpTip label="Help about the parent record">
                  Records of a nested table live inside a parent record, so every row you import
                  needs one — either the same parent for all of them, or one named per row by a
                  column.
                </HelpTip>
              </span>
              <select
                className="rounded border px-2 py-1"
                value={parentColumn}
                onChange={(event) => {
                  setParentColumn(event.target.value === "" ? "" : Number(event.target.value));
                  setParentId(null);
                }}
              >
                <option value="">— one parent for every row —</option>
                {header.map((columnName, index) => (
                  <option key={index} value={index}>
                    from column: {columnName}
                  </option>
                ))}
              </select>
              {parentColumn === "" && (
                <>
                  <input
                    className="rounded border px-2 py-1"
                    placeholder="search the parent record…"
                    value={parentQuery}
                    onChange={(event) => {
                      setParentQuery(event.target.value);
                      setParentId(null);
                    }}
                  />
                  {(parentCandidates.data ?? []).slice(0, 5).map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      className={`rounded-full border px-2 py-0.5 text-xs ${
                        parentId === candidate.id
                          ? "border-indigo-400 bg-indigo-50 text-indigo-800"
                          : "hover:bg-gray-50"
                      }`}
                      onClick={() => setParentId(candidate.id)}
                    >
                      {candidate.label}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
              disabled={doImport.isPending || (isNested && parentColumn === "" && !parentId)}
              type="button"
              onClick={() => doImport.mutate()}
            >
              Import {rows.length} rows
            </button>
            {aiStatus.data?.configured && (
              <button
                className="rounded border px-3 py-1.5 text-sm disabled:opacity-50"
                disabled={suggestMapping.isPending}
                type="button"
                onClick={() => suggestMapping.mutate()}
              >
                ✨ {suggestMapping.isPending ? t("ai.generating") : t("ai.suggestMapping")}
              </button>
            )}
          </div>
          {suggestMapping.isError && (
            <p className="mt-2 text-sm text-red-600">{suggestMapping.error.message}</p>
          )}
        </>
      )}

      {doImport.isError && <p className="mt-2 text-sm text-red-600">{doImport.error.message}</p>}
      {result && (
        <div className="mt-3 text-sm">
          <p>
            <span className="text-green-700">{result.imported} imported</span>
            {result.failed > 0 && <span className="text-red-600">, {result.failed} failed</span>}
          </p>
          {result.errors.slice(0, 5).map((rowError) => (
            <p key={rowError.row} className="text-xs text-red-600">
              row {rowError.row}: {rowError.messages.join("; ")}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
