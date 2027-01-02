import { type CSSProperties, type ReactNode, useState } from "react";
import type { RecordBlock, RecordLayout } from "../recordLayout";

/**
 * B178 — a record's blocks, placed.
 *
 * The columns appear when the *page* has room for them and not the window: the
 * same record is read on a screen of its own and in a popup over a list, and a
 * window's width says nothing of the second. Without room they follow one
 * another, in order.
 */
export default function RecordPage({
  layout,
  titleOf,
  render,
}: {
  layout: RecordLayout;
  titleOf: (block: RecordBlock) => string;
  /** Null for a block there is nothing to show in. */
  render: (block: RecordBlock) => ReactNode;
}) {
  const inColumn = (column: number) =>
    layout.blocks.flatMap((block, index) => {
      if (block.column !== column) return [];
      const content = render(block);
      if (content === null) return [];
      return [
        // The place in the list is what a block is: two may be the same in
        // everything else.
        <Block key={index} block={block} title={titleOf(block)}>
          {content}
        </Block>,
      ];
    });
  const top = inColumn(0);
  const columns = layout.columns.map((_, index) => inColumn(index + 1));
  return (
    <div className="@container mb-4 text-[0.8125rem] leading-snug" data-testid="record-page">
      {top.length > 0 && <div className="mb-3 flex flex-col gap-3">{top}</div>}
      <div
        className="grid grid-cols-1 items-start gap-3 @4xl:grid-cols-(--record-columns)"
        style={
          {
            "--record-columns": layout.columns
              .map((width) => (width === "narrow" ? "minmax(0,1fr)" : "minmax(0,2fr)"))
              .join(" "),
          } as CSSProperties
        }
      >
        {columns.map((blocks, index) => (
          <div key={index} className="flex min-w-0 flex-col gap-3">
            {blocks}
          </div>
        ))}
      </div>
    </div>
  );
}

function Block({
  block,
  title,
  children,
}: {
  block: RecordBlock;
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(block.closed !== true);
  // Figures are read at a glance: a frame and a heading around them is noise.
  if (block.kind === "numbers") return <>{children}</>;
  return (
    <section className="min-w-0 rounded-lg border px-3 py-2" data-block={block.kind}>
      <h3>
        <button
          type="button"
          className="flex w-full items-center gap-1 text-left font-semibold text-gray-600 text-xs uppercase tracking-wide dark:text-gray-300"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true">{open ? "▾" : "▸"}</span> {title}
        </button>
      </h3>
      {open && <div className="mt-1.5">{children}</div>}
    </section>
  );
}
