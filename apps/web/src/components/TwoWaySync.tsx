import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, type SyncDirection, type SyncResult, type TwoWayConfig, type TypeNode } from "../api";
import { useT } from "../i18n";

/** What a run did, or would do: only the lines there is something to say on. */
const LINES = [
  "inserted",
  "updated",
  "sentNew",
  "sentChanged",
  "conflicts",
  "gone",
  "unclear",
  "waiting",
  "failed",
] as const;

export function describeSync(result: SyncResult, t: ReturnType<typeof useT>): string {
  const lines = LINES.filter((line) => (result[line] ?? 0) > 0).map((line) =>
    t(`twoWay.${line}`, { count: String(result[line]) }),
  );
  return [...(lines.length > 0 ? lines : [t("twoWay.nothing")]), ...result.errors].join(" · ");
}

/** Kinds that hold links, which say nothing of which record this one is. */
const LINKS = new Set(["multiselect", "objectselect", "objectsuggest"]);

/**
 * B173 — turn a connector that brings rows in into one that keeps both sides
 * in step: which fields go which way, what two records are recognised by, and
 * whose value stands when both changed.
 *
 * The preview is offered once the setting is saved, and before the button that
 * syncs is the obvious next step: the first run writes to somebody's other
 * system, and nobody should learn from the result what it was going to do.
 */
export default function TwoWaySync({
  workspaceId,
  appId,
  connector,
  fields,
  onChanged,
}: {
  workspaceId: string;
  appId: string;
  connector: { id: string; config: Record<string, unknown> };
  fields: TypeNode[];
  onChanged: () => void;
}) {
  const t = useT();
  const stored = (connector.config.twoWay ?? null) as TwoWayConfig | null;
  const storedMatch =
    typeof connector.config.matchFieldId === "string" ? connector.config.matchFieldId : "";
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Record<string, { column: string | null; direction: string }>>(
    () =>
      Object.fromEntries(
        fields.map((field) => {
          const pair = stored?.fields.find((candidate) => candidate.fieldId === field.id);
          // Off until chosen: what leaves the app is for somebody to say. No
          // column until typed either, so that the guess can wait for the list.
          return [field.id, { column: pair?.column ?? null, direction: pair?.direction ?? "off" }];
        }),
      ),
  );
  const [match, setMatch] = useState(storedMatch);
  const [prefer, setPrefer] = useState<TwoWayConfig["prefer"]>(stored?.prefer ?? "there");
  const [touched, setTouched] = useState(false);

  const directions = useQuery({
    queryKey: ["sync-directions"],
    queryFn: api.syncDirections,
    enabled: open,
  });
  const eligible = fields.filter((field) => (directions.data?.[field.kind] ?? []).length > 0);
  // A service with a list of its columns: "First name" is its `firstname`.
  const columns = useQuery({
    queryKey: ["connector-columns", connector.id],
    queryFn: () => api.connectorColumns(workspaceId, appId, connector.id),
    enabled: open,
    retry: false,
  });
  const guess = (name: string) => {
    const same = (text?: string) => text?.trim().toLowerCase() === name.trim().toLowerCase();
    const listed = columns.data ?? [];
    const found =
      listed.find((column) => same(column.name)) ?? listed.find((column) => same(column.label));
    return found?.name ?? name;
  };
  const rowOf = (field: TypeNode) => {
    const row = rows[field.id];
    return { column: row?.column ?? guess(field.name), direction: row?.direction ?? "off" };
  };
  const chosen = eligible.filter((field) => rowOf(field).direction !== "off");
  const matchable = chosen.filter(
    (field) => rowOf(field).direction === "both" && !LINKS.has(field.kind),
  );
  const matchId = matchable.some((field) => field.id === match) ? match : "";

  const preview = useMutation({
    mutationFn: () => api.syncConnector(workspaceId, appId, connector.id, true),
  });
  const change = (apply: () => void) => {
    apply();
    setTouched(true);
    preview.reset();
  };
  const save = useMutation({
    mutationFn: (twoWay: TwoWayConfig | null) =>
      api.updateConnector(workspaceId, appId, connector.id, {
        twoWay,
        ...(twoWay ? { matchFieldId: matchId } : {}),
      }),
    onSuccess: () => {
      setTouched(false);
      preview.reset();
      onChanged();
    },
  });
  const error = save.error ?? preview.error ?? directions.error ?? columns.error;

  return (
    <div className="w-full border-t pt-1 text-xs" data-testid="two-way">
      <button
        type="button"
        className="text-blue-600 hover:underline dark:text-blue-400"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "▾" : "▸"} {stored ? "⇄ " : ""}
        {t("twoWay.open")}
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3 pb-1">
          <p className="text-gray-500 dark:text-gray-400">{t("twoWay.intro")}</p>
          <table className="max-w-xl">
            <thead className="text-left text-gray-500 dark:text-gray-400">
              <tr>
                <th className="pr-3 pb-1 font-medium">{t("twoWay.field")}</th>
                <th className="pr-3 pb-1 font-medium">{t("twoWay.direction")}</th>
                <th className="pb-1 font-medium">{t("twoWay.column")}</th>
              </tr>
            </thead>
            <tbody>
              {eligible.map((field) => {
                const row = rowOf(field);
                const set = (patch: Partial<typeof row>) =>
                  change(() => setRows({ ...rows, [field.id]: { ...row, ...patch } }));
                return (
                  <tr key={field.id}>
                    <td className="py-0.5 pr-3">{field.name}</td>
                    <td className="py-0.5 pr-3">
                      <select
                        className="rounded border px-1.5 py-0.5"
                        aria-label={`${field.name}: ${t("twoWay.direction")}`}
                        value={row.direction}
                        onChange={(event) => set({ direction: event.target.value })}
                      >
                        <option value="off">{t("twoWay.off")}</option>
                        {(directions.data?.[field.kind] ?? []).map((direction) => (
                          <option key={direction} value={direction}>
                            {t(`twoWay.${direction}`)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-0.5">
                      {row.direction !== "off" && (
                        <input
                          className="w-full rounded border px-1.5 py-0.5"
                          aria-label={`${field.name}: ${t("twoWay.column")}`}
                          list={`columns-${connector.id}`}
                          value={row.column}
                          onChange={(event) => set({ column: event.target.value })}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <datalist id={`columns-${connector.id}`}>
            {(columns.data ?? []).map((column) => (
              <option key={column.name} value={column.name}>
                {column.label}
              </option>
            ))}
          </datalist>
          <label className="flex flex-wrap items-center gap-2">
            {t("twoWay.match")}
            <select
              className="rounded border px-1.5 py-0.5"
              value={matchId}
              onChange={(event) => change(() => setMatch(event.target.value))}
            >
              <option value="">—</option>
              {matchable.map((field) => (
                <option key={field.id} value={field.id}>
                  {field.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-wrap items-center gap-2">
            {t("twoWay.prefer")}
            <select
              className="rounded border px-1.5 py-0.5"
              value={prefer}
              onChange={(event) =>
                change(() => setPrefer(event.target.value as TwoWayConfig["prefer"]))
              }
            >
              <option value="there">{t("twoWay.preferThere")}</option>
              <option value="here">{t("twoWay.preferHere")}</option>
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="rounded border px-2 py-0.5 disabled:opacity-50"
              disabled={!touched || matchId === "" || save.isPending}
              onClick={() =>
                save.mutate({
                  prefer,
                  fields: chosen.map((field) => ({
                    fieldId: field.id,
                    column: rowOf(field).column.trim(),
                    direction: rowOf(field).direction as SyncDirection,
                  })),
                })
              }
            >
              {t("twoWay.save")}
            </button>
            {stored && !touched && (
              <button
                type="button"
                className="rounded border px-2 py-0.5 text-blue-600 disabled:opacity-50 dark:text-blue-400"
                disabled={preview.isPending}
                onClick={() => preview.mutate()}
              >
                {t("twoWay.preview")}
              </button>
            )}
            {stored && (
              <button
                type="button"
                className="text-gray-500 hover:underline dark:text-gray-400"
                disabled={save.isPending}
                onClick={() => save.mutate(null)}
              >
                {t("twoWay.stop")}
              </button>
            )}
          </div>
          {preview.data && (
            <p role="status">
              {t("twoWay.wouldDo")} {describeSync(preview.data, t)}
            </p>
          )}
          {error && <p className="text-red-600 dark:text-red-400">{error.message}</p>}
        </div>
      )}
    </div>
  );
}
