import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { api, type FilterTree, type TypeNode } from "../api";
import { useSession } from "../auth-client";
import { buildCellContext, buildInputContext } from "../fieldContext";
import { useT } from "../i18n";
import { fillable, issuingOf } from "../issuing";
import { clientRegistry } from "../plugins";
import { type RecordBlock, startingValues } from "../recordLayout";
import { shownFields } from "../shownFields";
import NewEntryForm from "./NewEntryForm";

const FEW = 8;
const MANY = 200;
/** Columns when the maker has chosen none. */
const DEFAULT_COLUMNS = 4;

/**
 * B178 — the records of another table that point at this one, as a small list
 * beside it.
 *
 * Not `EntriesTable`: that one is a screen, with a search, a selection, saved
 * views and a popup in the address, and six of them on a page would be six
 * toolbars. This one shows, adds and leads on. The rows are asked for like any
 * list, so what the reader may not see is not here either.
 */
export default function RelatedRecords({
  workspaceId,
  appId,
  entryId,
  title,
  record,
  refs,
  block,
  table,
  fields,
}: {
  workspaceId: string;
  appId: string;
  /** The record they point at. */
  entryId: string;
  /** And its name, for the link a new one starts with. */
  title: string;
  /** What it says, for the values a new one takes from it. */
  record: Record<string, unknown>;
  /** The names of the records it points at. */
  refs: Record<string, string> | undefined;
  block: RecordBlock;
  table: TypeNode;
  fields: TypeNode[];
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const session = useSession();
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const link = fields.find((field) => field.id === block.fieldId);
  const several = link?.kind === "multiselect";
  const filter: FilterTree = {
    match: "all",
    conditions: [
      { fieldId: block.fieldId ?? "", op: several ? "contains" : "eq", value: entryId },
      ...(block.filter ? [block.filter] : []),
    ],
  };
  const limit = all ? MANY : FEW;
  const rows = useQuery({
    queryKey: [
      "entries",
      workspaceId,
      appId,
      table.id,
      "related",
      JSON.stringify(filter),
      JSON.stringify(block.sort ?? null),
      limit,
    ],
    queryFn: () =>
      api.entriesResolved(
        workspaceId,
        appId,
        table.id,
        undefined,
        undefined,
        undefined,
        limit,
        "all",
        block.sort ? [block.sort] : undefined,
        0,
        filter,
      ),
  });
  const create = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.createEntry(workspaceId, appId, { typeId: table.id, data }),
    onSuccess: () => {
      setAdding(false);
      void queryClient.invalidateQueries({ queryKey: ["entries", workspaceId, appId] });
    },
  });
  // The form reads a new object as "the record changed", so what is given is
  // taken when it opens: the record is fetched again behind it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  const given = useMemo(
    () => startingValues(block, entryId, fields, record),
    [block, entryId, fields, adding],
  );
  const issuing = issuingOf(table.config);

  const candidates = shownFields(fields).filter((field) => field.id !== block.fieldId);
  const columns = block.fieldIds
    ? block.fieldIds.flatMap((id) => fields.find((field) => field.id === id) ?? [])
    : candidates.slice(0, DEFAULT_COLUMNS);
  const entries = rows.data?.entries ?? [];
  const total = rows.data?.total ?? entries.length;
  const context = buildCellContext(rows.data?.refs, rows.data?.users);

  if (rows.error) return <p className="text-red-600 dark:text-red-400">{rows.error.message}</p>;
  return (
    <div>
      {entries.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs text-gray-500 dark:text-gray-400">
                {columns.map((field) => (
                  <th key={field.id} className="py-0.5 pr-3 font-medium">
                    {field.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t hover:bg-gray-50 dark:hover:bg-gray-800"
                  data-testid="related-row"
                >
                  {columns.map((field, index) => {
                    const Cell = clientRegistry.getFieldType(field.kind)?.Cell;
                    const cell = Cell ? (
                      <Cell value={entry.data[field.id]} config={field.config} context={context} />
                    ) : null;
                    return (
                      <td key={field.id} className="py-1 pr-3 align-top">
                        {index === 0 ? (
                          <Link
                            className="text-blue-600 hover:underline dark:text-blue-400"
                            to="/w/$workspaceId/a/$appId/t/$typeId/e/$entryId"
                            params={{ workspaceId, appId, typeId: table.id, entryId: entry.id }}
                          >
                            {!isBlank(entry.data[field.id])
                              ? cell
                              : field.id === issuing?.numberFieldId
                                ? t("issue.unnumbered")
                                : `#${entry.id.slice(-6)}`}
                          </Link>
                        ) : (
                          cell
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.isSuccess && entries.length === 0 && !adding && (
        <p className="text-gray-500 dark:text-gray-400">{t("recordPage.none")}</p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
        {!adding && (
          <button
            type="button"
            className="text-blue-600 hover:underline dark:text-blue-400"
            onClick={() => {
              create.reset();
              setAdding(true);
            }}
          >
            + {t("recordPage.add")}
          </button>
        )}
        {(all || total > entries.length) && (
          <button
            type="button"
            className="text-gray-500 hover:underline dark:text-gray-400"
            onClick={() => setAll(!all)}
          >
            {all ? t("recordPage.fewer") : t("recordPage.all", { count: String(total) })}
          </button>
        )}
      </div>
      {adding && (
        <div className="mt-2">
          <NewEntryForm
            userId={session.data?.user?.id ?? null}
            context={buildInputContext(workspaceId, appId, table.id, {
              ...refs,
              [entryId]: title,
            })}
            fields={fillable(issuing, null, fields)}
            given={given}
            pending={create.isPending}
            paused={create.isPaused}
            error={create.error}
            onSave={(data) => create.mutate(data)}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}
    </div>
  );
}

const isBlank = (value: unknown) => value === undefined || value === null || value === "";
