import { useMutation, useQuery } from "@tanstack/react-query";
import Papa from "papaparse";
import { useState } from "react";
import { api, type ImportResult, type TypeNode } from "../api";
import { mostSimilar } from "../fuzzyMatch";
import { useT } from "../i18n";

/** CSV import: parse in the browser, map columns to fields, bulk insert. */
export default function ImportPanel({
  workspaceId,
  appId,
  table,
  fields,
  onDone,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  fields: TypeNode[];
  onDone: () => void;
}) {
  const t = useT();
  const [header, setHeader] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [columns, setColumns] = useState<(string | null)[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);

  const doImport = useMutation({
    mutationFn: () => api.importRows(workspaceId, appId, { typeId: table.id, columns, rows }),
    onSuccess: (imported) => setResult(imported),
  });

  const aiStatus = useQuery({
    queryKey: ["ai", workspaceId],
    queryFn: () => api.aiStatus(workspaceId),
  });
  const suggestMapping = useMutation({
    mutationFn: () =>
      api.aiCsvMapping(workspaceId, appId, table.id, header, rows.slice(0, 3)),
    onSuccess: (proposal) => setColumns(proposal.columns),
  });

  const parseFile = (file: File) => {
    Papa.parse<string[]>(file, {
      skipEmptyLines: true,
      complete: (parsed) => {
        const all = parsed.data as string[][];
        if (all.length === 0) return;
        const [first, ...rest] = all;
        setHeader(first ?? []);
        setRows(rest);
        // Pre-map columns to fields: exact name match first, then fuzzy
        // (legacy likeliness.js Levenshtein) so "E-mail address" finds
        // "Email". Each field maps at most once — exact wins over fuzzy.
        const taken = new Set<string>();
        const exact = (first ?? []).map((columnName) => {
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
            const fuzzy = mostSimilar((first ?? [])[index] ?? "", candidates, (field) => field.name);
            if (fuzzy) taken.add(fuzzy.id);
            return fuzzy?.id ?? null;
          }),
        );
        setResult(null);
      },
    });
  };

  return (
    <div className="mb-4 rounded-lg border bg-amber-50/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Import CSV into {table.name}
        </h3>
        <button className="text-sm text-gray-500 hover:underline" type="button" onClick={onDone}>
          Close
        </button>
      </div>

      <input
        type="file"
        accept=".csv,text/csv"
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
                      <div className="text-xs text-gray-400">{columnName}</div>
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
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
              disabled={doImport.isPending}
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
