/**
 * Graphical formula builder — the node-editor view of a stored formula tree.
 *
 * The legacy platform's editor was the ONLY way to author a formula; here it is
 * one of two views over the same stored artefact (`config.tree`), the other
 * being plain text. Both write through the same parser/printer, so switching
 * views can never change what the formula means — `ast.test.ts` holds that
 * property.
 *
 * Browser-safe by construction: imports `./ast` (parse/print, no dependencies)
 * and `./catalog` (data), never the function library, whose encoding group
 * pulls in `node:crypto`.
 *
 * Node addressing is by PATH (child indexes from the root), not by node id:
 * paths exist for every tree including text-authored ones that carry no ids,
 * and the server-side evaluation trace uses the same addressing.
 */
import { useAutofocusRef } from "@simitless/plugin-sdk/client";
import { useMemo, useState } from "react";
import {
  parseFormula,
  printFormula,
  readFormulaAst,
  FORMULA_AST_VERSION,
  type FormulaNode,
} from "./ast";
import { FUNCTION_CATEGORIES, signatureOf } from "./catalog";

/** Sibling fields, passed by the schema designer through a transient config key. */
export interface BuilderField {
  id: string;
  name: string;
  kind: string;
}

export type NodePath = number[];

/** An empty slot the author still has to fill. Prints as `null`, so it parses back. */
const EMPTY: FormulaNode = { kind: "literal", value: null };

const isEmptySlot = (node: FormulaNode): boolean => node.kind === "literal" && node.value === null;

export function getAt(root: FormulaNode, path: NodePath): FormulaNode {
  let node = root;
  for (const index of path) {
    if (node.kind === "call") node = node.args[index] ?? EMPTY;
    else if (node.kind === "binary") node = index === 0 ? node.left : node.right;
    else if (node.kind === "unary") node = node.operand;
    else return EMPTY;
  }
  return node;
}

/** Immutable replace: a new root with the node at `path` swapped out. */
export function replaceAt(root: FormulaNode, path: NodePath, next: FormulaNode): FormulaNode {
  if (path.length === 0) return next;
  const [head, ...rest] = path as [number, ...number[]];
  if (root.kind === "call") {
    const args = root.args.slice();
    args[head] = replaceAt(args[head] ?? EMPTY, rest, next);
    return { ...root, args };
  }
  if (root.kind === "binary") {
    return head === 0
      ? { ...root, left: replaceAt(root.left, rest, next) }
      : { ...root, right: replaceAt(root.right, rest, next) };
  }
  if (root.kind === "unary") return { ...root, operand: replaceAt(root.operand, rest, next) };
  return root;
}

/** Sensible starting arguments when a function is picked from the catalogue. */
const DEFAULT_ARGS: Record<string, FormulaNode[]> = {
  parent: [{ kind: "literal", value: "" }],
  ref: [
    { kind: "literal", value: "" },
    { kind: "literal", value: "" },
  ],
  refs: [
    { kind: "literal", value: "" },
    { kind: "literal", value: "" },
  ],
  backlinks: [
    { kind: "literal", value: "" },
    { kind: "literal", value: "" },
  ],
  if: [EMPTY, EMPTY, EMPTY],
  ifs: [EMPTY, EMPTY, EMPTY],
  iferror: [EMPTY, EMPTY],
  round: [EMPTY, { kind: "literal", value: 2 }],
  dateadd: [EMPTY, { kind: "literal", value: 1 }, { kind: "literal", value: "day" }],
  datediff: [EMPTY, EMPTY, { kind: "literal", value: "day" }],
  sumif: [EMPTY, { kind: "literal", value: ">" }, EMPTY],
  countif: [EMPTY, EMPTY],
  clamp: [EMPTY, EMPTY, EMPTY],
  pmt: [EMPTY, EMPTY, EMPTY],
  substitute: [EMPTY, EMPTY, EMPTY],
};

function callNode(name: string): FormulaNode {
  return { kind: "call", name, args: (DEFAULT_ARGS[name] ?? [EMPTY]).map((arg) => ({ ...arg })) };
}

const OPERATORS = ["+", "-", "*", "/", "%", "^", "&", "=", "!=", ">", ">=", "<", "<="];

// ---------------------------------------------------------------------------
// Node picker — what a slot can become
// ---------------------------------------------------------------------------

function NodePicker({
  fields,
  onPick,
  onClose,
}: {
  fields: BuilderField[];
  onPick: (node: FormulaNode) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [literal, setLiteral] = useState("");
  const lower = query.trim().toLowerCase();
  // Explicitly true: this picker only exists because the maker just opened it,
  // and the search box is where the next keystroke belongs.
  const searchRef = useAutofocusRef<HTMLInputElement>(true);

  const matchingFields = fields.filter(
    (field) => lower === "" || field.name.toLowerCase().includes(lower),
  );
  const categories = FUNCTION_CATEGORIES.map((category) => ({
    ...category,
    names: category.names.filter((name) => lower === "" || name.includes(lower)),
  })).filter((category) => category.names.length > 0);

  const commitLiteral = () => {
    const text = literal.trim();
    if (text === "") return;
    const asNumber = Number(text);
    onPick(
      Number.isFinite(asNumber) && text !== ""
        ? { kind: "literal", value: asNumber }
        : text === "true" || text === "false"
          ? { kind: "literal", value: text === "true" }
          : { kind: "literal", value: text },
    );
  };

  return (
    <div className="absolute z-20 mt-1 max-h-80 w-80 overflow-y-auto rounded-lg border bg-white p-2 shadow-lg">
      <div className="mb-2 flex gap-1">
        <input
          ref={searchRef}
          className="w-full rounded border px-2 py-1 text-sm"
          placeholder="Search functions & fields…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
          }}
        />
        <button
          type="button"
          className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-600"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <form
        className="mb-2 flex gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          commitLiteral();
        }}
      >
        <input
          className="w-full rounded border px-2 py-1 text-sm"
          placeholder='Fixed value — 42, "text", true'
          value={literal}
          onChange={(event) => setLiteral(event.target.value)}
        />
        <button type="button" className="rounded border px-2 text-xs" onClick={commitLiteral}>
          Use
        </button>
      </form>

      {matchingFields.length > 0 && (
        <div className="mb-2">
          <p className="mb-1 text-[0.625rem] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Fields
          </p>
          <div className="flex flex-wrap gap-1">
            {matchingFields.map((field) => (
              <button
                key={field.id}
                type="button"
                className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 hover:bg-emerald-100"
                title={field.kind}
                onClick={() => onPick({ kind: "field", field: field.id })}
              >
                {field.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mb-2">
        <p className="mb-1 text-[0.625rem] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Operators
        </p>
        <div className="flex flex-wrap gap-1">
          {OPERATORS.map((op) => (
            <button
              key={op}
              type="button"
              className="rounded bg-gray-100 px-2 py-0.5 font-mono text-xs hover:bg-gray-200"
              onClick={() => onPick({ kind: "binary", op, left: EMPTY, right: EMPTY })}
            >
              {op}
            </button>
          ))}
        </div>
      </div>

      {categories.map((category) => (
        <div key={category.key} className="mb-2">
          <p className="mb-1 text-[0.625rem] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {category.label}
          </p>
          <div className="flex flex-wrap gap-1">
            {category.names.map((name) => (
              <button
                key={name}
                type="button"
                className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs text-blue-800 hover:bg-blue-100"
                title={signatureOf(name)}
                onClick={() => onPick(callNode(name))}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Node rendering
// ---------------------------------------------------------------------------

function NodeView({
  node,
  path,
  fields,
  selected,
  onSelect,
  trace,
}: {
  node: FormulaNode;
  path: NodePath;
  fields: BuilderField[];
  selected: NodePath | null;
  onSelect: (path: NodePath) => void;
  /** Optional per-node values (the evaluation trace), keyed by path string. */
  trace?: Record<string, unknown>;
}) {
  const key = path.join(".");
  const isSelected = selected !== null && selected.join(".") === key;
  const fieldName = (id: string) => fields.find((field) => field.id === id)?.name ?? id;
  const traceValue = trace?.[key];
  const shared = `cursor-pointer rounded border px-1.5 py-0.5 text-xs ${
    isSelected ? "border-blue-500 ring-2 ring-blue-200" : "border-gray-200 hover:border-blue-300"
  }`;
  const select = (event: React.MouseEvent) => {
    event.stopPropagation();
    onSelect(path);
  };
  // Sub-expressions nest (a binary node's operands are themselves clickable
  // nodes), so these can't be real <button>s — a button can't contain
  // another button. role="button" + a matching keydown is the honest
  // substitute; biome's useSemanticElements suggestion to use <button>
  // doesn't account for the nesting, so it's suppressed at the call sites.
  const selectOnKey = (event: React.KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    onSelect(path);
  };
  const badge =
    trace !== undefined && traceValue !== undefined ? (
      <span className="ml-1 rounded bg-amber-50 px-1 font-mono text-[0.625rem] text-amber-700">
        = {typeof traceValue === "string" ? traceValue : JSON.stringify(traceValue)}
      </span>
    ) : null;

  if (node.kind === "literal") {
    return (
      // biome-ignore lint/a11y/useSemanticElements: nested clickable nodes can't be <button>s, see `selectOnKey` above
      <span
        className={`${shared} ${isEmptySlot(node) ? "border-dashed text-gray-500 dark:text-gray-400" : "bg-gray-50"}`}
        onClick={select}
        onKeyDown={selectOnKey}
        role="button"
        tabIndex={0}
      >
        {isEmptySlot(node) ? "＋ pick…" : node.value === null ? "null" : JSON.stringify(node.value)}
        {badge}
      </span>
    );
  }
  if (node.kind === "field") {
    return (
      // biome-ignore lint/a11y/useSemanticElements: nested clickable nodes can't be <button>s, see `selectOnKey` above
      <span
        className={`${shared} bg-emerald-50 text-emerald-800`}
        onClick={select}
        onKeyDown={selectOnKey}
        role="button"
        tabIndex={0}
      >
        {fieldName(node.field)}
        {badge}
      </span>
    );
  }
  if (node.kind === "unary") {
    return (
      // biome-ignore lint/a11y/useSemanticElements: nested clickable nodes can't be <button>s, see `selectOnKey` above
      <span
        className={`${shared} bg-white`}
        onClick={select}
        onKeyDown={selectOnKey}
        role="button"
        tabIndex={0}
      >
        −(
        <NodeView
          node={node.operand}
          path={[...path, 0]}
          fields={fields}
          selected={selected}
          onSelect={onSelect}
          trace={trace}
        />
        ){badge}
      </span>
    );
  }
  if (node.kind === "binary") {
    return (
      // biome-ignore lint/a11y/useSemanticElements: nested clickable nodes can't be <button>s, see `selectOnKey` above
      <span
        className={`${shared} inline-flex items-center gap-1 bg-white`}
        onClick={select}
        onKeyDown={selectOnKey}
        role="button"
        tabIndex={0}
      >
        <NodeView
          node={node.left}
          path={[...path, 0]}
          fields={fields}
          selected={selected}
          onSelect={onSelect}
          trace={trace}
        />
        <span className="font-mono text-gray-500">{node.op}</span>
        <NodeView
          node={node.right}
          path={[...path, 1]}
          fields={fields}
          selected={selected}
          onSelect={onSelect}
          trace={trace}
        />
        {badge}
      </span>
    );
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: nested clickable nodes can't be <button>s, see `selectOnKey` above
    <span
      className={`${shared} inline-flex flex-wrap items-center gap-1 bg-blue-50/40`}
      onClick={select}
      onKeyDown={selectOnKey}
      role="button"
      tabIndex={0}
      title={signatureOf(node.name)}
    >
      <span className="font-mono text-blue-800">{node.name}(</span>
      {node.args.map((arg, index) => (
        <span key={index} className="inline-flex items-center gap-1">
          {index > 0 && <span className="text-gray-500 dark:text-gray-400">,</span>}
          <NodeView
            node={arg}
            path={[...path, index]}
            fields={fields}
            selected={selected}
            onSelect={onSelect}
            trace={trace}
          />
        </span>
      ))}
      <span className="font-mono text-blue-800">)</span>
      {badge}
    </span>
  );
}

// ---------------------------------------------------------------------------
// The builder
// ---------------------------------------------------------------------------

export function FormulaBuilder({
  tree,
  fields,
  onChange,
  trace,
}: {
  /** The stored tree, or null when the formula is empty. */
  tree: FormulaNode | null;
  fields: BuilderField[];
  onChange: (root: FormulaNode) => void;
  trace?: Record<string, unknown>;
}) {
  const [selected, setSelected] = useState<NodePath | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const root = tree ?? EMPTY;

  const select = (path: NodePath) => {
    setSelected(path);
    setPickerOpen(true);
  };
  const selectedNode = selected ? getAt(root, selected) : null;

  const put = (node: FormulaNode) => {
    onChange(replaceAt(root, selected ?? [], node));
    setPickerOpen(false);
  };

  return (
    <div className="relative">
      <div className="rounded-lg border bg-white p-2 leading-7">
        <NodeView
          node={root}
          path={[]}
          fields={fields}
          selected={selected}
          onSelect={select}
          trace={trace}
        />
      </div>

      {selected && selectedNode && (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span className="font-medium">
            {isEmptySlot(selectedNode) ? "Empty slot" : "Selected node"}
          </span>
          {selectedNode.kind === "call" && (
            <>
              <button
                type="button"
                className="rounded border px-2 py-0.5 hover:bg-gray-50"
                onClick={() => put({ ...selectedNode, args: [...selectedNode.args, { ...EMPTY }] })}
              >
                + argument
              </button>
              {selectedNode.args.length > 1 && (
                <button
                  type="button"
                  className="rounded border px-2 py-0.5 hover:bg-gray-50"
                  onClick={() => put({ ...selectedNode, args: selectedNode.args.slice(0, -1) })}
                >
                  − argument
                </button>
              )}
            </>
          )}
          {!isEmptySlot(selectedNode) && (
            <>
              <button
                type="button"
                className="rounded border px-2 py-0.5 hover:bg-gray-50"
                title="Wrap this node as the first argument of a function"
                onClick={() => {
                  // Wrapping keeps the existing node: sum → sum(existing).
                  setPickerOpen(false);
                  const wrapped: FormulaNode = {
                    kind: "call",
                    name: "round",
                    args: [selectedNode, { kind: "literal", value: 2 }],
                  };
                  put(wrapped);
                }}
              >
                wrap in round()
              </button>
              <button
                type="button"
                className="rounded border px-2 py-0.5 text-red-600 hover:bg-red-50"
                onClick={() => put({ ...EMPTY })}
              >
                clear
              </button>
            </>
          )}
        </div>
      )}

      {pickerOpen && selected && (
        <NodePicker fields={fields} onPick={put} onClose={() => setPickerOpen(false)} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The two-view config editor (graphical ⇄ text)
// ---------------------------------------------------------------------------

/** Server-side trace hook, passed by the host through the transient `_trace` key. */
type TraceFn = (body: { formula?: string; tree?: unknown }) => Promise<{
  value: unknown;
  steps: Record<string, unknown>;
  sample: { entryId: string | null; dummy: boolean };
}>;

export function CalculationConfigEditor({
  config,
  onChange,
}: {
  config: Record<string, unknown>;
  onChange: (config: Record<string, unknown>) => void;
}) {
  const fields = useMemo(
    () => (Array.isArray(config._fields) ? (config._fields as BuilderField[]) : []),
    [config._fields],
  );
  const traceFn = typeof config._trace === "function" ? (config._trace as TraceFn) : null;
  const [trace, setTrace] = useState<Awaited<ReturnType<TraceFn>> | null>(null);
  const [traceError, setTraceError] = useState<string | null>(null);
  const [tracing, setTracing] = useState(false);
  const stored = readFormulaAst(config.tree);
  const storedText =
    stored !== null
      ? printFormula(stored.root)
      : typeof config.formula === "string"
        ? config.formula
        : "";

  const [view, setView] = useState<"builder" | "text">("builder");
  const [text, setText] = useState<string | null>(null); // null = mirror stored
  const [textError, setTextError] = useState<string | null>(null);

  const commit = (root: FormulaNode) => {
    // Both spellings are written together so the text view, the AI prompt and
    // any older reader of `formula` see the same formula the tree stores.
    onChange({
      ...config,
      tree: { v: FORMULA_AST_VERSION, root },
      formula: printFormula(root),
    });
    setText(null);
    setTextError(null);
    setTrace(null); // the formula changed; an old trace would describe the wrong tree
  };

  const runTrace = async () => {
    if (!traceFn) return;
    setTracing(true);
    setTraceError(null);
    try {
      const payload =
        stored !== null
          ? { tree: { v: FORMULA_AST_VERSION, root: stored.root } }
          : { formula: storedText };
      setTrace(await traceFn(payload));
    } catch (error) {
      setTraceError(error instanceof Error ? error.message : String(error));
      setTrace(null);
    } finally {
      setTracing(false);
    }
  };

  const applyText = (value: string) => {
    setText(value);
    if (value.trim() === "") {
      const { tree: _tree, formula: _formula, ...rest } = config;
      void _tree;
      void _formula;
      onChange(rest);
      setTextError(null);
      return;
    }
    try {
      commit(parseFormula(value));
      setText(value); // keep the author's spelling while they type
    } catch (error) {
      // Typing through invalid intermediate states is normal; show, don't block.
      setTextError(error instanceof Error ? error.message : String(error));
    }
  };

  // Fall back to the text view when there is a text formula that does not
  // parse (older config, hand-edited) — the builder cannot represent it.
  const treeForBuilder = stored?.root ?? (storedText.trim() ? tryParse(storedText) : null);

  return (
    <div className="text-sm">
      <div className="mb-1 flex items-center gap-2">
        <span className="text-gray-500">Formula</span>
        <div className="ml-auto flex rounded border text-xs">
          <button
            type="button"
            className={`px-2 py-0.5 ${view === "builder" ? "bg-blue-600 text-white" : "text-gray-500"}`}
            onClick={() => setView("builder")}
          >
            Builder
          </button>
          <button
            type="button"
            className={`px-2 py-0.5 ${view === "text" ? "bg-blue-600 text-white" : "text-gray-500"}`}
            onClick={() => setView("text")}
          >
            Text
          </button>
        </div>
      </div>

      {view === "builder" ? (
        treeForBuilder !== null || storedText.trim() === "" ? (
          <FormulaBuilder
            tree={treeForBuilder}
            fields={fields}
            onChange={commit}
            trace={trace?.steps}
          />
        ) : (
          <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
            This formula has a syntax error, so the builder cannot display it — fix it in the Text
            view first.
          </p>
        )
      ) : (
        <div>
          <textarea
            className="w-full rounded border px-2 py-1 font-mono text-xs"
            rows={3}
            placeholder="round({{fieldId}} * 1.2, 2)"
            value={text ?? storedText}
            onChange={(event) => applyText(event.target.value)}
          />
          {textError !== null && <p className="mt-0.5 text-xs text-red-600">{textError}</p>}
          <p className="mt-0.5 text-[0.6875rem] text-gray-500 dark:text-gray-400">
            Reference fields as {"{{fieldId}}"}. The builder and this text edit the same formula.
          </p>
        </div>
      )}

      <label className="mt-1.5 flex items-center gap-2 text-xs text-gray-500">
        Computed
        <select
          className="rounded border px-1.5 py-0.5"
          value={
            config.mode === "init" || config.mode === "manual" ? (config.mode as string) : "auto"
          }
          onChange={(event) => {
            const mode = event.target.value;
            const { mode: _previous, ...rest } = config;
            void _previous;
            onChange(mode === "auto" ? rest : { ...rest, mode });
          }}
        >
          <option value="auto">automatically, on every change</option>
          <option value="init">once at creation — hand-editable after</option>
          <option value="manual">only when someone presses “recalculate”</option>
        </select>
      </label>

      {traceFn !== null && storedText.trim() !== "" && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            className="rounded border px-2 py-0.5 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            disabled={tracing}
            onClick={() => void runTrace()}
            title="Evaluate against a real record and show every step's value on its node"
          >
            {tracing ? "Testing…" : "▶ Test formula"}
          </button>
          {trace !== null && (
            <span className="text-gray-600">
              result:{" "}
              <code
                className={`rounded px-1 ${
                  String(trace.value).startsWith("#ERR")
                    ? "bg-red-50 text-red-700"
                    : "bg-amber-50 text-amber-800"
                }`}
              >
                {typeof trace.value === "string" ? trace.value : JSON.stringify(trace.value)}
              </code>{" "}
              <span className="text-gray-500 dark:text-gray-400">
                {trace.sample.dummy ? "(sample values — no records yet)" : "(latest record)"}
              </span>
            </span>
          )}
          {traceError !== null && <span className="text-red-600">{traceError}</span>}
        </div>
      )}
      <label className="mt-1 flex items-center gap-2">
        <span className="text-gray-500">Shown as</span>
        <select
          className="rounded border px-2 py-0.5"
          value={typeof config.currency === "string" ? config.currency : ""}
          onChange={(event) => onChange({ ...config, currency: event.target.value || undefined })}
        >
          <option value="">what it gives</option>
          {["EUR", "USD", "GBP", "CHF", "CAD", "JPY"].map((code) => (
            <option key={code} value={code}>
              an amount in {code}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function tryParse(text: string): FormulaNode | null {
  try {
    return parseFormula(text);
  } catch {
    return null;
  }
}
