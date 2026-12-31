import {
  defineClientPlugin,
  type FieldLike,
  HelpTip,
  type MatrixAnswer,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";
import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { type Cell, editorOf, gridOf, optionsOf, tally, typedValue } from "./grid";

/**
 * Matrix (B170): one field down, one across, and a third in every square,
 * changed where it stands. Sites by supplier with the state of each account;
 * people by month with what each promised.
 *
 * The table behind it is the one *between* the two, a record for each square
 * that says something. An empty square is a record nobody has made, and typing
 * in it makes it.
 */

const LINKS = ["objectselect", "objectsuggest"];
const AXES = [...LINKS, "dropdownselect", "valueselect", "buttonselect"];

const axisFields = (fields: FieldLike[]) => fields.filter((field) => AXES.includes(field.kind));
const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

/** The three fields, each falling to the first that fits and is not taken. */
function rolesOf(config: Record<string, unknown>, fields: FieldLike[]) {
  const named = (id: unknown) => fields.find((field) => field.id === id);
  const axes = axisFields(fields);
  const links = axes.filter((field) => LINKS.includes(field.kind));
  const row = named(config.rowFieldId) ?? links[0] ?? axes[0];
  const column =
    named(config.columnFieldId) ?? [...links, ...axes].find((field) => field.id !== row?.id);
  const value =
    named(config.valueFieldId) ??
    fields.find((field) => field !== row && field !== column && editorOf(field) !== null);
  return { row, column, value };
}

function MatrixConfigEditor({ config, onChange, fields, tables = [] }: ViewConfigEditorProps) {
  const roles = rolesOf(config, fields);
  const rowTable = tables.find((table) => table.id === roles.row?.config.targetTypeId);
  const pick = (label: string, key: string, from: FieldLike[], value: string, none?: string) => (
    <label className="flex items-center gap-2">
      <span className="text-gray-500 dark:text-gray-400">{label}</span>
      <select
        className="rounded border px-2 py-1"
        value={value}
        onChange={(event) => onChange({ ...config, [key]: event.target.value || undefined })}
      >
        {(none || !value) && <option value="">{none ?? "—"}</option>}
        {from.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
  const tick = (label: string, key: string) => (
    <label className="flex items-center gap-1.5">
      <input
        type="checkbox"
        checked={config[key] === true}
        onChange={(event) => onChange({ ...config, [key]: event.target.checked || undefined })}
      />
      {label}
    </label>
  );
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {pick("Rows", "rowFieldId", axisFields(fields), roles.row?.id ?? "")}
      {pick("Columns", "columnFieldId", axisFields(fields), roles.column?.id ?? "")}
      {pick(
        "Squares",
        "valueFieldId",
        fields.filter((field) => field !== roles.row && field !== roles.column),
        roles.value?.id ?? "",
      )}
      {rowTable && axisFields(rowTable.fields).length > 0 && (
        <span className="flex items-center gap-1">
          {pick(
            "Choose rows by",
            "rowsBy",
            axisFields(rowTable.fields),
            text(config.rowsBy) ?? "",
            "—",
          )}
          <HelpTip label="Help about choosing rows">
            Puts a list above the grid that keeps only some of its rows: a customer’s sites and not
            everybody’s.
          </HelpTip>
        </span>
      )}
      {tick("Hide empty rows", "hideEmptyRows")}
      {tick("Hide empty columns", "hideEmptyColumns")}
    </div>
  );
}

const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

function MatrixView({ fields, config, renderCell, context }: ViewProps) {
  const { row, column, value } = rolesOf(config, fields);
  const [rowsIn, setRowsIn] = useState("");
  const [answer, setAnswer] = useState<MatrixAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The square being changed, and the record in it, if it has one. */
  const [editing, setEditing] = useState<{ row: string; column: string; id?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [heading, setHeading] = useState<{ axis: "row" | "column"; key: string } | null>(null);

  const matrix = context?.matrix;
  const rowsBy = text(config.rowsBy);
  const question =
    row && column && value
      ? JSON.stringify({
          rowFieldId: row.id,
          columnFieldId: column.id,
          valueFieldId: value.id,
          rowsBy,
          rowsIn: rowsBy && rowsIn ? rowsIn : undefined,
        })
      : null;
  // Somebody else's edit, and this view's own: both arrive as the host having
  // read the table again.
  const changed = context?.changed;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `changed` is the signal to ask again
  useEffect(() => {
    if (!matrix || !question) return;
    let current = true;
    matrix(JSON.parse(question))
      .then((found) => {
        if (!current) return;
        setAnswer(found);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (current) setError(messageOf(cause));
      });
    return () => {
      current = false;
    };
  }, [matrix, question, changed]);

  const { hideEmptyRows, hideEmptyColumns } = config;
  const grid = useMemo(
    () =>
      answer &&
      gridOf(answer, {
        emptyRows: hideEmptyRows === true,
        emptyColumns: hideEmptyColumns === true,
      }),
    [answer, hideEmptyRows, hideEmptyColumns],
  );

  if (!matrix || !context)
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        This view needs the app context to run.
      </p>
    );
  if (!row || !column || !value)
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        A matrix needs two fields that link to a record or hold one of a list of options, and a
        third for its squares.
      </p>
    );
  if (!grid || !answer)
    return error ? (
      <p className="text-sm text-red-600" role="alert">
        {error}
      </p>
    ) : (
      <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>
    );

  const editor = editorOf(value);
  const counts = tally(grid, value);
  const upright = grid.columns.length > 8;

  const write = async (work: () => Promise<unknown>) => {
    setSaving(true);
    try {
      await work();
      setEditing(null);
      setError(null);
    } catch (cause) {
      // The square stays open, holding what was typed.
      setError(messageOf(cause));
    } finally {
      setSaving(false);
    }
  };
  const save = (at: { row: string; column: string; id?: string }, next: unknown) =>
    write(async () => {
      if (at.id) {
        await context.patch?.(at.id, { [value.id]: next });
      } else {
        // Nothing typed in an empty square is not a record to make.
        if (next === null || !context.create) return;
        at.id = (
          await context.create({ [row.id]: at.row, [column.id]: at.column, [value.id]: next })
        ).id;
      }
      // Drawn now. The grid is read again as well, and until it is the square
      // would otherwise go back to what it said before.
      const { id } = at;
      setAnswer(
        (known) =>
          known && {
            ...known,
            cells: [
              ...known.cells.filter((cell) => cell.id !== id),
              { id, row: at.row, column: at.column, value: next },
            ],
          },
      );
    });

  const linkOf = (field: FieldLike, key: string) =>
    LINKS.includes(field.kind) && typeof field.config.targetTypeId === "string"
      ? context.entryLink?.(field.config.targetTypeId, key)
      : undefined;
  const recordLink = (id: string) =>
    context.typeId ? context.entryLink?.(context.typeId, id) : undefined;

  /** The records of one line, the filtered-out ones left alone. */
  const lineOf = (at: { axis: "row" | "column"; key: string }): Cell[] =>
    (at.axis === "row"
      ? grid.columns.flatMap((other) => grid.at(at.key, other.key))
      : grid.rows.flatMap((other) => grid.at(other.key, at.key))
    ).filter((cell) => !cell.hidden);

  const headingButton = (axis: "row" | "column", item: { key: string; label: string }) => (
    <button
      type="button"
      className="text-left font-medium hover:underline"
      title={item.label}
      aria-expanded={heading?.axis === axis && heading.key === item.key}
      onClick={() =>
        setHeading(
          heading?.axis === axis && heading.key === item.key ? null : { axis, key: item.key },
        )
      }
    >
      {item.label}
    </button>
  );

  const square = (rowItem: { key: string; label: string }, columnItem: typeof rowItem) => {
    const at = { row: rowItem.key, column: columnItem.key };
    const name = `${rowItem.label}, ${columnItem.label}`;
    const cells = grid.at(at.row, at.column);
    const open = editing?.row === at.row && editing.column === at.column ? editing : null;
    const input = (id?: string) => (
      <SquareInput
        field={value}
        name={name}
        initial={cells.find((cell) => cell.id === id)?.value}
        saving={saving}
        onSave={(next) => void save({ ...at, id }, next)}
        onCancel={() => setEditing(null)}
      />
    );
    const start = (id?: string, current?: unknown) => {
      if (saving) return;
      if (editor === "toggle") void save({ ...at, id }, current !== true);
      else if (editor) setEditing({ ...at, id });
      // Nothing to type here, so the record is made and its form does the rest.
      else if (!id)
        void write(async () => context.create?.({ [row.id]: at.row, [column.id]: at.column }));
    };
    if (cells.length === 0)
      return open ? (
        input()
      ) : (
        <button
          type="button"
          className="h-7 w-full rounded text-gray-300 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-600 dark:hover:bg-gray-800"
          aria-label={`Fill ${name}`}
          onClick={() => start()}
        >
          +
        </button>
      );
    return cells.map((cell) => {
      if (cell.hidden)
        return (
          <span key={cell.id} className="text-gray-400" title="Hidden by the filter">
            ⋯
          </span>
        );
      if (open?.id === cell.id) return <span key={cell.id}>{input(cell.id)}</span>;
      const link = recordLink(cell.id);
      const blank = cell.value === null || cell.value === "";
      return (
        <span key={cell.id} className="group flex items-center justify-center gap-1">
          {editor ? (
            <button
              type="button"
              className="min-h-7 rounded px-1.5 hover:ring-1 hover:ring-gray-400"
              aria-label={`${name}: ${blank ? "blank" : String(cell.value)}`}
              onClick={() => start(cell.id, cell.value)}
            >
              {blank ? "—" : renderCell(value, cell.value, answer.names)}
            </button>
          ) : blank ? (
            "—"
          ) : (
            renderCell(value, cell.value, answer.names)
          )}
          {link && (
            <a
              className="text-blue-600 text-xs opacity-40 hover:opacity-100 focus:opacity-100"
              href={link}
              aria-label={`Open ${name}`}
            >
              ↗
            </a>
          )}
        </span>
      );
    });
  };

  return (
    <div data-testid="matrix-view">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {answer.groups && (
          <select
            className="rounded border px-2 py-1"
            aria-label="Which rows"
            value={rowsIn}
            onChange={(event) => {
              setRowsIn(event.target.value);
              setHeading(null);
              setEditing(null);
            }}
          >
            <option value="">All</option>
            {answer.groups.map((group) => (
              <option key={group.key} value={group.key}>
                {group.label}
              </option>
            ))}
          </select>
        )}
        <span className="flex flex-wrap gap-3 text-xs" data-testid="matrix-counts">
          {counts.said.map(({ label, count, colour }) => (
            <span key={label} className="flex items-center gap-1">
              {colour && (
                <span
                  aria-hidden
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: colour }}
                />
              )}
              {label} {count.toLocaleString()}
            </span>
          ))}
          <span className="text-gray-500 dark:text-gray-400">
            empty {counts.empty.toLocaleString()}
          </span>
        </span>
      </div>
      {(answer.truncated.rows || answer.truncated.columns || answer.truncated.cells) && (
        <p className="mb-2 text-amber-700 text-xs dark:text-amber-400">
          There is more than a grid can hold: the first {answer.rows.length} rows and{" "}
          {answer.columns.length} columns are shown.
          {answer.truncated.cells && " Some squares that look empty are not."}
        </p>
      )}
      {error && (
        <p className="mb-2 text-red-600 text-sm" role="alert">
          {error}
        </p>
      )}
      {heading && (
        <LinePanel
          key={`${heading.axis}:${heading.key}`}
          label={
            (heading.axis === "row" ? answer.rows : answer.columns).find(
              (item) => item.key === heading.key,
            )?.label ?? ""
          }
          link={linkOf(heading.axis === "row" ? row : column, heading.key)}
          field={value}
          cells={lineOf(heading)}
          saving={saving}
          onSet={
            context.patchMany &&
            ((ids, next) => void write(async () => context.patchMany?.(ids, { [value.id]: next })))
          }
          onClose={() => setHeading(null)}
        />
      )}
      <div className="max-h-[70vh] overflow-auto rounded-lg border">
        <table className="border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-20 border-b bg-white px-3 py-2 text-left align-bottom font-medium dark:bg-gray-900">
                {row.name}
              </th>
              {grid.columns.map((item) => (
                <th
                  key={item.key}
                  scope="col"
                  className="sticky top-0 z-10 border-b bg-white px-2 py-2 align-bottom dark:bg-gray-900"
                >
                  <div
                    className="mx-auto max-h-40 overflow-hidden"
                    style={
                      upright ? { writingMode: "vertical-rl", transform: "rotate(180deg)" } : {}
                    }
                  >
                    {headingButton("column", item)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((item) => (
              <tr key={item.key}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 max-w-64 truncate border-b bg-white px-3 py-1 text-left dark:bg-gray-900"
                >
                  {headingButton("row", item)}
                </th>
                {grid.columns.map((other) => (
                  <td key={other.key} className="min-w-10 border-b px-1 py-0.5 text-center">
                    {square(item, other)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {(grid.rows.length === 0 || grid.columns.length === 0) && (
          <p className="p-3 text-gray-500 text-sm dark:text-gray-400">
            Nothing to show: there are no {grid.rows.length === 0 ? "rows" : "columns"} here.
          </p>
        )}
      </div>
    </div>
  );
}

function SquareInput({
  field,
  name,
  initial,
  saving,
  onSave,
  onCancel,
}: {
  field: FieldLike;
  name: string;
  initial: unknown;
  saving: boolean;
  onSave: (value: unknown) => void;
  onCancel: () => void;
}) {
  const editor = editorOf(field);
  const [draft, setDraft] = useState(
    typeof initial === "string" || typeof initial === "number" ? String(initial) : "",
  );
  const next = typedValue(editor, draft);
  const onEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") onCancel();
  };
  if (editor === "options")
    return (
      <select
        // Opened by the click that put it here; without the focus a second
        // click would be needed to reach it, and Escape would do nothing.
        // biome-ignore lint/a11y/noAutofocus: see above
        autoFocus
        className="rounded border px-1 py-0.5"
        aria-label={name}
        value={draft}
        disabled={saving}
        onKeyDown={onEscape}
        onBlur={() => !saving && onCancel()}
        onChange={(event) => {
          setDraft(event.target.value);
          onSave(event.target.value || null);
        }}
      >
        <option value="">—</option>
        {optionsOf(field).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (next !== undefined) onSave(next);
      }}
    >
      <input
        // biome-ignore lint/a11y/noAutofocus: as above
        autoFocus
        className={`w-28 rounded border px-1 py-0.5 ${next === undefined ? "border-red-500" : ""}`}
        type={editor === "date" ? "date" : "text"}
        inputMode={editor === "number" ? "decimal" : undefined}
        aria-label={name}
        aria-invalid={next === undefined}
        value={draft}
        disabled={saving}
        onKeyDown={onEscape}
        onChange={(event) => setDraft(event.target.value)}
        // Leaving a square saves it, as leaving a spreadsheet's does.
        onBlur={() => {
          if (saving) return;
          if (next === undefined || next === (initial ?? null)) onCancel();
          else onSave(next);
        }}
      />
    </form>
  );
}

/** One row or one column: where it goes, and one value for all of it. */
function LinePanel({
  label,
  link,
  field,
  cells,
  saving,
  onSet,
  onClose,
}: {
  label: string;
  link?: string;
  field: FieldLike;
  cells: Cell[];
  saving: boolean;
  onSet?: (ids: string[], value: unknown) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState("");
  const options = editorOf(field) === "options" ? optionsOf(field) : [];
  return (
    <div
      className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm"
      data-testid="matrix-line"
    >
      <span className="font-medium">{label}</span>
      {link && (
        <a className="text-blue-600 hover:underline" href={link}>
          Open
        </a>
      )}
      {onSet && options.length > 0 && cells.length > 0 && (
        <span className="flex items-center gap-2">
          <select
            className="rounded border px-1 py-0.5"
            aria-label={`${field.name} for all of ${label}`}
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
          >
            <option value="">{field.name}…</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="rounded border px-2 py-0.5 disabled:opacity-50"
            disabled={!chosen || saving}
            onClick={() =>
              onSet(
                cells.map((cell) => cell.id),
                chosen,
              )
            }
          >
            Set all {cells.length} filled
          </button>
        </span>
      )}
      <button type="button" className="ml-auto text-gray-500 hover:underline" onClick={onClose}>
        Close
      </button>
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-matrix",
  views: [
    {
      kind: "matrix",
      name: "Matrix",
      View: MatrixView,
      ConfigEditor: MatrixConfigEditor,
      requires: [{ kinds: AXES }],
    },
  ],
});
