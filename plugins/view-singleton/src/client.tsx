import { defineClientPlugin, type FieldLike, type ViewProps } from "@simitless/plugin-sdk/client";

/**
 * B14 — the two legacy singleton display kinds:
 *
 * - `panel`: ONE record's fields shown as a compact inline box (legacy
 *   panel — maxItems 1, used for "settings"/"details" sub-objects);
 * - `fullcontent`: ONE record fills the page like a document (legacy
 *   fullcontent — defaultPageSize 1), field labels receding so the content
 *   reads as a page, not a form.
 *
 * Both render the FIRST record and say so when more exist — a singleton
 * view over a multi-record table is a modelling smell worth surfacing,
 * not hiding (legacy showed only the first too, silently).
 */

function visibleFields(fields: FieldLike[], config: Record<string, unknown>): FieldLike[] {
  const ids = Array.isArray(config.visibleFieldIds) ? (config.visibleFieldIds as string[]) : null;
  return ids && ids.length > 0 ? fields.filter((field) => ids.includes(field.id)) : fields;
}

function Empty() {
  return (
    <p className="text-gray-500 dark:text-gray-400">No record yet — add the one this view shows.</p>
  );
}

function OthersNote({ count }: { count: number }) {
  if (count <= 1) return null;
  return (
    <p className="mt-2 text-xs text-amber-700">
      Showing the first of {count} records — this view is meant for a single record.
    </p>
  );
}

function PanelView({ entries, fields, config, renderCell, onEdit, onDelete }: ViewProps) {
  const entry = entries[0];
  if (!entry) return <Empty />;
  const shown = visibleFields(fields, config);
  return (
    <div>
      <div className="max-w-2xl rounded-lg border p-4">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          {shown.map((field) => (
            <div key={field.id}>
              <dt className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {field.name}
              </dt>
              <dd className="mt-0.5">{renderCell(field, entry.data[field.id])}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex justify-end gap-3 text-sm">
          <button
            className="text-blue-600 hover:underline"
            type="button"
            onClick={() => onEdit(entry.id)}
          >
            Edit
          </button>
          <button
            className="text-red-600 dark:text-red-400 hover:underline"
            type="button"
            onClick={() => onDelete(entry.id)}
          >
            Delete
          </button>
        </div>
      </div>
      <OthersNote count={entries.length} />
    </div>
  );
}

function FullContentView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
  const entry = entries[0];
  if (!entry) return <Empty />;
  const shown = visibleFields(fields, config);
  // The first text-bearing field acts as the page title (legacy fullcontent).
  const [title, ...body] = shown;
  return (
    <article className="mx-auto max-w-3xl">
      {title && (
        <h2 className="mb-4 text-2xl font-semibold">{renderCell(title, entry.data[title.id])}</h2>
      )}
      <div className="space-y-6">
        {body.map((field) => (
          <section key={field.id}>
            <h3 className="mb-1 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {field.name}
            </h3>
            <div className="prose max-w-none text-[0.9375rem] leading-relaxed">
              {renderCell(field, entry.data[field.id])}
            </div>
          </section>
        ))}
      </div>
      <p className="mt-6 text-right text-sm">
        <button
          className="text-blue-600 hover:underline"
          type="button"
          onClick={() => onEdit(entry.id)}
        >
          Edit this page
        </button>
      </p>
      <OthersNote count={entries.length} />
    </article>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-singleton",
  views: [
    { kind: "panel", name: "Panel (single record)", View: PanelView },
    { kind: "fullcontent", name: "Full content (page)", View: FullContentView },
  ],
});
