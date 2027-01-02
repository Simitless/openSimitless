import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type FilterTree, type TypeNode } from "../api";
import { useT } from "../i18n";
import {
  copiesInto,
  BLOCK_KINDS,
  type BlockKind,
  type ColumnWidth,
  moveBlock,
  type RecordBlock,
  type RecordLayout,
  relationsTo,
} from "../recordLayout";
import { shownFields } from "../shownFields";
import FilterGroupBuilder from "./FilterBuilder";

const control = "rounded border px-1.5 py-0.5";

/**
 * B178 — arrange a record's page, with the page itself underneath as it will
 * be. Nothing is kept until Save, and only people who may change the table
 * are offered it.
 */
export default function RecordLayoutEditor({
  workspaceId,
  appId,
  table,
  nodes,
  layout,
  titleOf,
  onChange,
  onClose,
}: {
  workspaceId: string;
  appId: string;
  table: TypeNode;
  nodes: TypeNode[];
  layout: RecordLayout;
  titleOf: (block: RecordBlock) => string;
  onChange: (layout: RecordLayout) => void;
  onClose: () => void;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (recordLayout: RecordLayout | undefined) =>
      api.updateType(workspaceId, appId, table.id, { config: { ...table.config, recordLayout } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["types", workspaceId, appId] });
      onClose();
    },
  });
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  const operatorsFor = (fieldId: string) => {
    const kind = nodes.find((node) => node.id === fieldId)?.kind;
    return fieldTypes.data?.find((meta) => meta.kind === kind)?.operators ?? [];
  };
  const fieldsOf = (typeId: string) =>
    shownFields(nodes.filter((node) => node.parentId === typeId && node.kind !== "object"));
  const relations = relationsTo(table.id, nodes);
  const nested = nodes.filter((node) => node.parentId === table.id && node.kind === "object");

  const setBlocks = (blocks: RecordBlock[]) => onChange({ ...layout, blocks });
  const change = (index: number, patch: Partial<RecordBlock>) =>
    setBlocks(layout.blocks.map((block, at) => (at === index ? { ...block, ...patch } : block)));
  const setColumns = (count: number) => {
    const columns = Array.from({ length: count }, (_, at) => layout.columns[at] ?? "narrow");
    onChange({
      columns,
      // What stood in a column that is gone goes to the last one left.
      blocks: layout.blocks.map((block) => ({ ...block, column: Math.min(block.column, count) })),
    });
  };
  const add = (choice: string) => {
    const [kind, typeId, fieldId] = choice.split(":") as [BlockKind, string?, string?];
    const figures = fieldsOf(table.id).slice(0, 1);
    setBlocks([
      ...layout.blocks,
      {
        kind,
        column: kind === "numbers" ? 0 : Math.min(2, layout.columns.length),
        ...(typeId ? { typeId } : {}),
        ...(fieldId ? { fieldId } : {}),
        ...(kind === "numbers" ? { fieldIds: figures.map((field) => field.id) } : {}),
      },
    ]);
  };
  const columnNames = [
    t("recordPage.top"),
    ...layout.columns.map((_, index) => t("recordPage.column", { number: String(index + 1) })),
  ];

  return (
    <section
      className="mb-4 rounded-lg border border-amber-300 bg-amber-50/50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/30"
      data-testid="record-layout-editor"
    >
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1">
          {t("recordPage.columns")}
          <select
            className={control}
            value={layout.columns.length}
            onChange={(event) => setColumns(Number(event.target.value))}
          >
            {[1, 2, 3].map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
        {layout.columns.map((width, index) => (
          <select
            key={index}
            className={control}
            aria-label={columnNames[index + 1]}
            value={width}
            onChange={(event) =>
              onChange({
                ...layout,
                columns: layout.columns.map((one, at) =>
                  at === index ? (event.target.value as ColumnWidth) : one,
                ),
              })
            }
          >
            <option value="narrow">{t("recordPage.narrow")}</option>
            <option value="wide">{t("recordPage.wide")}</option>
          </select>
        ))}
        <select
          className={control}
          aria-label={t("recordPage.addBlock")}
          value=""
          onChange={(event) => add(event.target.value)}
        >
          <option value="">{t("recordPage.addBlock")}</option>
          {BLOCK_KINDS.filter((kind) => kind !== "related" && kind !== "nested").map((kind) => (
            <option key={kind} value={kind}>
              {titleOf({ kind, column: 1 })}
            </option>
          ))}
          {relations.map(({ table: other, field }) => (
            <option key={field.id} value={`related:${other.id}:${field.id}`}>
              {other.name} ({field.name})
            </option>
          ))}
          {nested.map((node) => (
            <option key={node.id} value={`nested:${node.id}`}>
              {node.name}
            </option>
          ))}
        </select>
      </div>
      <ol className="flex flex-col gap-1">
        {layout.blocks.map((block, index) => {
          const name = titleOf(block);
          const owner = block.kind === "related" ? (block.typeId ?? "") : table.id;
          const choosable = ["fields", "numbers", "related"].includes(block.kind);
          const fields = choosable ? fieldsOf(owner) : [];
          const chosen = block.fieldIds ?? [];
          return (
            <li
              key={index}
              className="flex flex-wrap items-start gap-2 border-t pt-1"
              data-testid="layout-block"
            >
              {block.kind === "numbers" ? (
                // Drawn without a heading, so there is none to write.
                <span className="w-44 px-1.5 py-0.5">{name}</span>
              ) : (
                <input
                  className={`${control} w-44`}
                  aria-label={t("recordPage.blockTitle")}
                  placeholder={titleOf({ ...block, title: undefined })}
                  value={block.title ?? ""}
                  onChange={(event) => change(index, { title: event.target.value || undefined })}
                />
              )}
              <select
                className={control}
                aria-label={t("recordPage.place", { name })}
                value={block.column}
                onChange={(event) => change(index, { column: Number(event.target.value) })}
              >
                {columnNames.map((label, column) => (
                  <option key={label} value={column}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={control}
                aria-label={t("recordPage.up", { name })}
                onClick={() => setBlocks(moveBlock(layout.blocks, index, -1))}
              >
                ↑
              </button>
              <button
                type="button"
                className={control}
                aria-label={t("recordPage.down", { name })}
                onClick={() => setBlocks(moveBlock(layout.blocks, index, 1))}
              >
                ↓
              </button>
              {block.kind !== "numbers" && (
                <label className="flex items-center gap-1 py-0.5">
                  <input
                    type="checkbox"
                    checked={block.closed === true}
                    onChange={(event) =>
                      change(index, { closed: event.target.checked || undefined })
                    }
                  />
                  {t("recordPage.folded")}
                </label>
              )}
              {choosable && (
                <details>
                  <summary className="cursor-pointer py-0.5 text-blue-600 dark:text-blue-400">
                    {t("recordPage.chooseFields")}
                    {chosen.length > 0 ? ` (${chosen.length})` : ""}
                  </summary>
                  <div className="flex max-w-xl flex-wrap gap-x-3 gap-y-1 py-1">
                    {fields.map((field) => (
                      <label key={field.id} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={chosen.includes(field.id)}
                          onChange={(event) => {
                            // In the order they are ticked, which is the only
                            // place to say it.
                            const next = event.target.checked
                              ? [...chosen, field.id]
                              : chosen.filter((id) => id !== field.id);
                            change(index, { fieldIds: next.length > 0 ? next : undefined });
                          }}
                        />
                        {field.name}
                      </label>
                    ))}
                  </div>
                  {block.kind !== "numbers" && (
                    <p className="text-gray-500 text-xs dark:text-gray-400">
                      {t(block.kind === "fields" ? "recordPage.restHint" : "recordPage.firstHint")}
                    </p>
                  )}
                </details>
              )}
              {block.kind === "related" && (
                <>
                  <details>
                    <summary className="cursor-pointer py-0.5 text-blue-600 dark:text-blue-400">
                      {t("recordPage.copies")}
                      {block.copies ? ` (${Object.keys(block.copies).length})` : ""}
                    </summary>
                    <div className="grid w-fit grid-cols-[auto_auto] items-center gap-x-2 gap-y-1 py-1">
                      {fields.flatMap((to) => {
                        const sources = fieldsOf(table.id).filter((from) => copiesInto(to, from));
                        if (to.id === block.fieldId || sources.length === 0) return [];
                        const { [to.id]: chosenSource, ...others } = block.copies ?? {};
                        return [
                          <span key={`${to.id}:name`}>{to.name} ←</span>,
                          <select
                            key={to.id}
                            className={control}
                            aria-label={`${to.name} ←`}
                            value={chosenSource ?? ""}
                            onChange={(event) => {
                              const next = event.target.value
                                ? { ...others, [to.id]: event.target.value }
                                : others;
                              change(index, {
                                copies: Object.keys(next).length > 0 ? next : undefined,
                              });
                            }}
                          >
                            <option value="">—</option>
                            {sources.map((from) => (
                              <option key={from.id} value={from.id}>
                                {from.name}
                              </option>
                            ))}
                          </select>,
                        ];
                      })}
                    </div>
                  </details>
                  <details>
                    <summary className="cursor-pointer py-0.5 text-blue-600 dark:text-blue-400">
                      {t("data.filter")}
                      {block.filter ? ` (${block.filter.conditions.length})` : ""}
                    </summary>
                    <FilterGroupBuilder
                      fields={fields}
                      group={block.filter ?? ({ match: "all", conditions: [] } as FilterTree)}
                      operatorsFor={operatorsFor}
                      onChange={(filter) =>
                        change(index, { filter: filter.conditions.length > 0 ? filter : undefined })
                      }
                    />
                  </details>
                  <select
                    className={control}
                    aria-label={t("recordPage.order", { name })}
                    value={block.sort ? `${block.sort.fieldId}:${block.sort.dir}` : ""}
                    onChange={(event) => {
                      const [fieldId, dir] = event.target.value.split(":");
                      change(index, {
                        sort: fieldId ? { fieldId, dir: dir === "-1" ? -1 : 1 } : undefined,
                      });
                    }}
                  >
                    <option value="">{t("recordPage.newest")}</option>
                    {fields.flatMap((field) => [
                      <option key={`${field.id}:1`} value={`${field.id}:1`}>
                        {field.name} ↑
                      </option>,
                      <option key={`${field.id}:-1`} value={`${field.id}:-1`}>
                        {field.name} ↓
                      </option>,
                    ])}
                  </select>
                </>
              )}
              <button
                type="button"
                className="px-1 py-0.5 text-red-600 dark:text-red-400"
                aria-label={t("recordPage.remove", { name })}
                onClick={() => setBlocks(layout.blocks.filter((_, at) => at !== index))}
              >
                ✕
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
          disabled={save.isPending}
          onClick={() => save.mutate(layout)}
        >
          {t("recordPage.save")}
        </button>
        <button
          type="button"
          className="text-gray-600 hover:underline dark:text-gray-300"
          onClick={onClose}
        >
          {t("recordPage.cancel")}
        </button>
        {table.config.recordLayout !== undefined && (
          <button
            type="button"
            className="text-gray-600 hover:underline dark:text-gray-300"
            disabled={save.isPending}
            onClick={() => save.mutate(undefined)}
          >
            {t("recordPage.standard")}
          </button>
        )}
        {save.error && <span className="text-red-600">{save.error.message}</span>}
      </div>
    </section>
  );
}
