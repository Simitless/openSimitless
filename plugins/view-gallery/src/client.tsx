import {
  defineClientPlugin,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewPlugin,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/**
 * Gallery family (legacy gallery/cardgallery/minicardgallery/cardssm):
 * image-led grids at different densities. The image comes from a
 * configured image field; entries without one show a placeholder.
 */

function imageUrlOf(entry: ViewProps["entries"][number], imageFieldId: string | undefined): string | null {
  if (!imageFieldId) return null;
  const value = entry.data[imageFieldId] as { url?: unknown } | undefined;
  return value && typeof value.url === "string" ? value.url : null;
}

function ImageFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  const images = fields.filter((field) => field.kind === "image");
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Image field</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.imageFieldId === "string" ? config.imageFieldId : ""}
        onChange={(event) => onChange({ ...config, imageFieldId: event.target.value || undefined })}
      >
        <option value="">—</option>
        {images.map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function makeGalleryView(options: {
  columns: string;
  imageHeight: string;
  detailFields: number;
}): (props: ViewProps) => React.ReactNode {
  return function GalleryView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
    const imageFieldId = typeof config.imageFieldId === "string" ? config.imageFieldId : undefined;
    const textFields = fields.filter((field) => field.id !== imageFieldId);
    const [title, ...rest] = textFields;
    return (
      <div className={`grid gap-3 ${options.columns}`}>
        {entries.map((entry) => {
          const url = imageUrlOf(entry, imageFieldId);
          return (
            <button
              key={entry.id}
              type="button"
              className="overflow-hidden rounded-lg border text-left hover:shadow"
              onClick={() => onEdit(entry.id)}
            >
              {url ? (
                <img className={`w-full object-cover ${options.imageHeight}`} src={url} alt="" />
              ) : (
                <div className={`flex w-full items-center justify-center bg-gray-100 text-2xl text-gray-300 ${options.imageHeight}`}>
                  ▦
                </div>
              )}
              <div className="p-2">
                {title && (
                  <div className="truncate text-sm font-medium">
                    {renderCell(title, entry.data[title.id])}
                  </div>
                )}
                {rest.slice(0, options.detailFields).map((field) => (
                  <div key={field.id} className="truncate text-xs text-gray-500">
                    {renderCell(field, entry.data[field.id])}
                  </div>
                ))}
              </div>
            </button>
          );
        })}
        {entries.length === 0 && <p className="text-gray-400">No entries.</p>}
      </div>
    );
  };
}

const views: ViewPlugin[] = [
  {
    kind: "gallery",
    name: "Gallery",
    View: makeGalleryView({ columns: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4", imageHeight: "h-32", detailFields: 0 }),
    ConfigEditor: ImageFieldEditor,
  },
  {
    kind: "cardgallery",
    name: "Card gallery",
    View: makeGalleryView({ columns: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3", imageHeight: "h-40", detailFields: 3 }),
    ConfigEditor: ImageFieldEditor,
  },
  {
    kind: "minicardgallery",
    name: "Mini cards",
    View: makeGalleryView({ columns: "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6", imageHeight: "h-20", detailFields: 0 }),
    ConfigEditor: ImageFieldEditor,
  },
  {
    kind: "cardssm",
    name: "Small cards",
    View: makeGalleryView({ columns: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4", imageHeight: "h-24", detailFields: 1 }),
    ConfigEditor: ImageFieldEditor,
  },
];

export default defineClientPlugin({ name: "@simitless/view-gallery", views });
