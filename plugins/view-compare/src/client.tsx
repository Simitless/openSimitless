import {
  type CompareAnswer,
  defineClientPlugin,
  type FieldLike,
  HelpTip,
  inlineEditorOf,
  optionsOf,
  ValueInput,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  type Board,
  boardOf,
  choicesOf,
  deadlinesOf,
  expectedOf,
  gapOf,
  isLink,
  isMeasure,
  isOption,
  type Line,
  numberOf,
  rolesOf,
  timeLeft,
} from "./board";

/**
 * Compare (B171): what several people answered to one request, side by side,
 * with who has not answered and how long is left. Prices from suppliers, bids,
 * quotes from tradesmen, scores from a jury.
 */

const toggled = (list: string[], id: string) =>
  list.includes(id) ? list.filter((other) => other !== id) : [...list, id];
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

function CompareConfigEditor({ config, onChange, fields, tables = [] }: ViewConfigEditorProps) {
  // The table being drawn is the one that holds these fields.
  const typeId = tables.find((table) =>
    table.fields.some((field) => field.id === fields[0]?.id),
  )?.id;
  const roles = rolesOf(config, fields, tables, typeId);
  const { requests } = roles;
  const others = fields.filter((field) => field !== roles.group);
  const pick = (label: string, key: string, from: FieldLike[], value?: FieldLike) =>
    from.length > 0 && (
      <label className="flex items-center gap-2">
        <span className="text-gray-500 dark:text-gray-400">{label}</span>
        <select
          className="rounded border px-2 py-1"
          value={value?.id ?? ""}
          onChange={(event) => onChange({ ...config, [key]: event.target.value })}
        >
          <option value="">—</option>
          {from.map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </label>
    );
  const several = (
    label: string,
    key: string,
    from: { id: string; name: string }[],
    chosen: string[],
  ) =>
    from.length > 0 && (
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="float-left mr-2 text-gray-500 dark:text-gray-400">{label}</legend>
        {from.map((item) => (
          <label key={item.id} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={chosen.includes(item.id)}
              onChange={() => onChange({ ...config, [key]: toggled(chosen, item.id) })}
            />
            {item.name}
          </label>
        ))}
      </fieldset>
    );
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {pick("Answers to", "groupFieldId", fields.filter(isLink), roles.group)}
      {pick("From", "whoFieldId", others, roles.who)}
      {pick("State", "statusFieldId", others.filter(isOption), roles.status)}
      {several(
        "Compare",
        "measureIds",
        fields.filter(isMeasure),
        roles.measures.map((field) => field.id),
      )}
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={config.highest === true}
          onChange={(event) => onChange({ ...config, highest: event.target.checked || undefined })}
        />
        The highest is best
      </label>
      {roles.status && (
        <span className="flex items-center gap-1">
          {several(
            "Done when",
            "doneValues",
            optionsOf(roles.status).map((option) => ({ id: option, name: option })),
            strings(config.doneValues),
          )}
          <HelpTip label="Help about what is done">
            An answer with a number is always done. Tick the states that also need nothing more,
            such as a refusal.
          </HelpTip>
        </span>
      )}
      {requests && pick("Closes", "deadlineFieldId", deadlinesOf(requests), roles.deadline)}
      {requests &&
        pick("Chosen one", "choiceFieldId", choicesOf(requests, typeId, roles.who), roles.choice)}
      {requests && expectedOf(requests, roles.who).length > 0 && (
        <span className="flex items-center gap-1">
          {pick(
            "Should answer",
            "expectedFieldId",
            expectedOf(requests, roles.who),
            roles.expected,
          )}
          <HelpTip label="Help about who should answer">
            Those a request names here are listed as waiting before they have a record, so nobody is
            forgotten.
          </HelpTip>
        </span>
      )}
      {several(
        "Also show",
        "alsoIds",
        others.filter(
          (field) =>
            field !== roles.who && field !== roles.status && !roles.measures.includes(field),
        ),
        roles.also.map((field) => field.id),
      )}
    </div>
  );
}

const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/** Its own component, so that the seconds redraw a clock and not the board. */
function Countdown({ closesAt }: { closesAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = timeLeft(closesAt, now);
  if (left === null) return <span className="text-gray-500 dark:text-gray-400">closed</span>;
  const minutes = (Date.parse(closesAt) - now) / 60_000;
  return (
    <time
      dateTime={closesAt}
      title={new Date(closesAt).toLocaleString()}
      className={`font-semibold tabular-nums ${
        minutes < 15
          ? "text-red-700 dark:text-red-400"
          : minutes < 60
            ? "text-amber-700 dark:text-amber-400"
            : ""
      }`}
    >
      {left}
    </time>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-36 rounded-lg border px-3 py-2">
      <div className="font-semibold text-xl">{children}</div>
      <div className="text-gray-500 text-xs dark:text-gray-400">{label}</div>
    </div>
  );
}

function CompareView({ fields, config, renderCell, context }: ViewProps) {
  const tables = context?.tables;
  const typeId = context?.typeId;
  const roles = useMemo(
    () => rolesOf(config, fields, tables ?? [], typeId),
    [config, fields, tables, typeId],
  );
  const { group, who, status, measures, also, requests, deadline, choice, expected } = roles;
  const [all, setAll] = useState(false);
  const [answer, setAnswer] = useState<CompareAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Null until somebody opens or closes one: the most pressing is open. */
  const [open, setOpen] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<{ line: string; field: string } | null>(null);
  /** Moves when this view changed the requests' table, which is not the host's. */
  const [asked, setAsked] = useState(0);

  const compare = context?.compare;
  const changed = context?.changed;
  // Not before the tables are known: the deadline is a field of another one.
  const question =
    group && requests
      ? JSON.stringify({
          groupFieldId: group.id,
          fieldIds: [status, ...measures, ...also].flatMap((field) => (field ? [field.id] : [])),
          whoFieldId: who?.id,
          deadlineFieldId: deadline?.id,
          choiceFieldId: choice?.id,
          expectedFieldId: expected?.id,
          all,
        })
      : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `changed` and `asked` are signals to ask again
  useEffect(() => {
    if (!compare || !question) return;
    let current = true;
    compare(JSON.parse(question))
      .then((found) => {
        if (current) setAnswer(found);
      })
      .catch((cause: unknown) => {
        if (current) setError(messageOf(cause));
      });
    return () => {
      current = false;
    };
  }, [compare, question, changed, asked]);

  const { doneValues, highest } = config;
  const boards = useMemo(() => {
    const rules = { doneValues: strings(doneValues), highest: highest === true };
    return new Map(
      (answer?.groups ?? []).map((item) => [
        item.id,
        boardOf(item, answer?.records ?? [], roles, rules, typeId),
      ]),
    );
  }, [answer, roles, doneValues, highest, typeId]);

  const muted = "text-gray-500 dark:text-gray-400";
  if (!compare || !context)
    return <p className={`text-sm ${muted}`}>This view needs the app context to run.</p>;
  if (!group)
    return (
      <p className={`text-sm ${muted}`}>
        A comparison needs a field that links each record to what it answers.
      </p>
    );
  if (!answer)
    return error ? (
      <p className="text-red-600 text-sm" role="alert">
        {error}
      </p>
    ) : (
      <p className={`text-sm ${muted}`}>Loading…</p>
    );

  const isOpen = (id: string) => (open ? open.includes(id) : id === answer.groups[0]?.id);
  const toggle = (id: string) =>
    setOpen(toggled(open ?? answer.groups.slice(0, 1).map((item) => item.id), id));

  const write = async (work: () => Promise<unknown>) => {
    setSaving(true);
    setError(null);
    try {
      await work();
      setEditing(null);
      setAsked((count) => count + 1);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setSaving(false);
    }
  };
  /** The record of a line, made now if this is the first thing said about it. */
  const save = (request: string, line: Line, data: Record<string, unknown>) =>
    write(async () => {
      if (line.recordId) return context.patch?.(line.recordId, data);
      if (Object.values(data).every((value) => value === null)) return;
      return context.create?.({
        [group.id]: request,
        ...(who ? { [who.id]: line.who } : {}),
        ...data,
      });
    });
  const choose = (request: string, line: Line) =>
    write(async () => {
      if (!choice || !requests) return;
      const value = choice.config.targetTypeId === typeId ? line.recordId : line.who;
      await context.patch?.(request, { [choice.id]: line.chosen ? null : value }, requests.id);
    });

  const nameOf = (line: Line): string =>
    typeof line.who === "string" ? (answer.names.refs[line.who] ?? line.who) : "?";

  const cell = (request: string, line: Line, field: FieldLike, best?: number) => {
    const value = line.data[field.id];
    const editor = inlineEditorOf(field);
    const blank = value === null || value === undefined || value === "";
    const label = `${field.name}, ${nameOf(line)}`;
    if (editing?.line === line.key && editing.field === field.id)
      return (
        <ValueInput
          field={field}
          name={label}
          initial={value}
          saving={saving}
          onSave={(next) => void save(request, line, { [field.id]: next })}
          onCancel={() => setEditing(null)}
        />
      );
    const gap = gapOf(value, best);
    const isBest = best !== undefined && numberOf(value) === best;
    const shown = (
      <>
        {blank ? <span className="text-gray-400">—</span> : renderCell(field, value, answer.names)}
        {isBest && (
          <span className="ml-1 rounded bg-green-100 px-1 text-green-800 text-xs">best</span>
        )}
        {gap !== null && (
          <span className={`ml-1 text-xs ${muted}`}>
            {gap > 0 ? "+" : "−"}
            {Math.abs(gap).toFixed(1)}%
          </span>
        )}
      </>
    );
    if (!editor) return shown;
    return (
      <button
        type="button"
        className="min-h-7 rounded px-1 hover:ring-1 hover:ring-gray-400"
        aria-label={`${label}: ${blank ? "blank" : String(value)}${isBest ? ", best" : ""}`}
        disabled={saving}
        onClick={() =>
          editor === "toggle"
            ? void save(request, line, { [field.id]: value !== true })
            : setEditing({ line: line.key, field: field.id })
        }
      >
        {shown}
      </button>
    );
  };

  const row = (request: string, line: Line, board: Board) => {
    const link = line.recordId && typeId ? context.entryLink?.(typeId, line.recordId) : undefined;
    return (
      <tr key={line.key} className={line.chosen ? "bg-green-50 dark:bg-green-950" : undefined}>
        <th scope="row" className="px-2 py-1 text-left font-medium">
          {line.chosen && <span title="Chosen">🏆 </span>}
          {who && line.who ? renderCell(who, line.who, answer.names) : "—"}
          {link && (
            <a
              className="ml-1 text-blue-600 text-xs"
              href={link}
              aria-label={`Open ${nameOf(line)}`}
            >
              ↗
            </a>
          )}
        </th>
        {status && <td className="px-2 py-1">{cell(request, line, status)}</td>}
        {measures.map((field) => (
          <td key={field.id} className="px-2 py-1 text-right tabular-nums">
            {cell(request, line, field, board.best[field.id])}
          </td>
        ))}
        {also.map((field) => (
          <td key={field.id} className="px-2 py-1">
            {cell(request, line, field)}
          </td>
        ))}
        {choice && (
          <td className="px-2 py-1 text-right">
            {(line.recordId || choice.config.targetTypeId !== typeId) && (
              <button
                type="button"
                className="text-blue-600 text-xs hover:underline"
                aria-label={`${line.chosen ? "Undo the choice of" : "Choose"} ${nameOf(line)}`}
                disabled={saving}
                onClick={() => void choose(request, line)}
              >
                {line.chosen ? "undo" : "choose"}
              </button>
            )}
          </td>
        )}
      </tr>
    );
  };

  const now = Date.now();
  const openGroups = answer.groups.filter(
    (item) => item.closesAt === null || Date.parse(item.closesAt) > now,
  );
  const next = openGroups.flatMap((item) => (item.closesAt ? [item.closesAt] : [])).sort()[0];
  const waiting = openGroups.reduce(
    (count, item) => count + (boards.get(item.id)?.waiting.length ?? 0),
    0,
  );
  const width = 1 + (status ? 1 : 0) + measures.length + also.length + (choice ? 1 : 0);
  const heading = (label: string) => (
    <tr>
      <th
        colSpan={width}
        className="bg-gray-50 px-2 py-1 text-left font-semibold text-xs dark:bg-gray-800"
      >
        {label}
      </th>
    </tr>
  );

  return (
    <div data-testid="compare-view" className="space-y-3">
      <div className="flex flex-wrap items-stretch gap-3">
        <Tile label={deadline ? "open" : requests?.name.toLowerCase() || "requests"}>
          {openGroups.length}
        </Tile>
        <Tile label="answers to chase">{waiting}</Tile>
        {deadline && (
          <Tile label="until the next one closes">
            {next ? <Countdown closesAt={next} /> : <span className={muted}>—</span>}
          </Tile>
        )}
        {deadline && (
          <label className="ml-auto flex items-center gap-1.5 self-end text-sm">
            <input
              type="checkbox"
              checked={all}
              onChange={(event) => {
                setAll(event.target.checked);
                setOpen(null);
              }}
            />
            Closed ones too
          </label>
        )}
      </div>
      {answer.truncated && (
        <p className="text-amber-700 text-xs dark:text-amber-400">
          There is more than can be shown here: this is the first {answer.groups.length}.
        </p>
      )}
      {error && (
        <p className="text-red-600 text-sm" role="alert">
          {error}
        </p>
      )}
      {answer.groups.length === 0 && (
        <p className={`text-sm ${muted}`}>
          {deadline && !all ? "Nothing is open." : "There is nothing to compare yet."}
        </p>
      )}
      {answer.groups.map((item) => {
        const board = boards.get(item.id);
        if (!board) return null;
        const total = board.settled.length + board.waiting.length;
        const [first] = measures;
        const best = first && board.best[first.id];
        const link = requests && context.entryLink?.(requests.id, item.id);
        const chosen = board.settled.concat(board.waiting).find((line) => line.chosen);
        return (
          <section key={item.id} aria-label={item.label} className="rounded-lg border">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <button
                type="button"
                className="font-semibold"
                aria-expanded={isOpen(item.id)}
                onClick={() => toggle(item.id)}
              >
                <span aria-hidden>{isOpen(item.id) ? "▾" : "▸"}</span> {item.label}
              </button>
              {link && (
                <a className="text-blue-600 text-xs" href={link} aria-label={`Open ${item.label}`}>
                  ↗
                </a>
              )}
              {chosen && <span>🏆 {nameOf(chosen)}</span>}
              <span className={muted}>
                {board.settled.length} of {total} done
              </span>
              {first && best !== undefined && (
                <span className={muted}>
                  best {first.name} {renderCell(first, best)}
                </span>
              )}
              {board.waiting.length > 0 && (
                <span className="text-amber-700 dark:text-amber-400">
                  {board.waiting.length} to chase
                </span>
              )}
              {item.closesAt && (
                <span className="ml-auto">
                  <Countdown closesAt={item.closesAt} />
                </span>
              )}
            </div>
            {isOpen(item.id) && (
              <div className="overflow-x-auto border-t">
                {total === 0 ? (
                  <p className={`px-3 py-2 text-sm ${muted}`}>Nobody has answered yet.</p>
                ) : (
                  // One table for both halves, so that a price still to be
                  // negotiated lines up under the ones it is up against.
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left">
                        <th className="px-2 py-1 font-medium">{who?.name}</th>
                        {status && <th className="px-2 py-1 font-medium">{status.name}</th>}
                        {measures.map((field) => (
                          <th key={field.id} className="px-2 py-1 text-right font-medium">
                            {field.name}
                          </th>
                        ))}
                        {also.map((field) => (
                          <th key={field.id} className="px-2 py-1 font-medium">
                            {field.name}
                          </th>
                        ))}
                        {choice && <td />}
                      </tr>
                    </thead>
                    <tbody>
                      {board.settled.length > 0 && heading(`Done (${board.settled.length})`)}
                      {board.settled.map((line) => row(item.id, line, board))}
                      {board.waiting.length > 0 && heading(`To chase (${board.waiting.length})`)}
                      {board.waiting.map((line) => row(item.id, line, board))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-compare",
  views: [
    {
      kind: "compare",
      name: "Compare",
      View: CompareView,
      ConfigEditor: CompareConfigEditor,
      requires: [{ kinds: ["objectselect", "objectsuggest"] }],
    },
  ],
});
