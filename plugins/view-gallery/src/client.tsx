import {
  defineClientPlugin,
  HelpTip,
  type ViewConfigEditorProps,
  type ViewPlugin,
  type ViewProps,
} from "@simitless/plugin-sdk/client";
import { FolderConfigEditor, FolderView } from "./folder";

/**
 * Gallery family (legacy gallery/cardgallery/minicardgallery/cardssm):
 * image-led grids at different densities. The image comes from a
 * configured image field; entries without one show a placeholder.
 */

function imageUrlOf(
  entry: ViewProps["entries"][number],
  imageFieldId: string | undefined,
): string | null {
  if (!imageFieldId) return null;
  const value = entry.data[imageFieldId] as { url?: unknown } | undefined;
  return value && typeof value.url === "string" ? value.url : null;
}

/**
 * B13 P2 — full-screen browse of the gallery's images: the ⤢ corner button
 * asks the host overlay to open with the WHOLE set (arrow-key navigation),
 * via the same `simitless:preview-file` DOM event file cells use. Card
 * click keeps opening the record.
 */
function requestGalleryPreview(
  event: React.MouseEvent,
  gallery: { url: string; name: string }[],
  index: number,
): void {
  event.stopPropagation(); // never trigger the card's onEdit
  const custom = new CustomEvent("simitless:preview-file", {
    detail: { ...gallery[index], gallery, index },
    cancelable: true,
  });
  window.dispatchEvent(custom);
}

function ImageFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  const images = fields.filter((field) => field.kind === "image");
  return (
    <span className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
        <span className="text-gray-500">Image field</span>
        <select
          className="rounded border px-2 py-1"
          value={typeof config.imageFieldId === "string" ? config.imageFieldId : ""}
          onChange={(event) =>
            onChange({ ...config, imageFieldId: event.target.value || undefined })
          }
        >
          <option value="">—</option>
          {images.map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </label>
      {/* B30 (legacy opts.hideDetails): tiles as pure images, no text under them. */}
      <span className="flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={config.hideDetails === true}
            onChange={(event) => {
              const next = { ...config, hideDetails: event.target.checked || undefined };
              if (next.hideDetails === undefined) delete next.hideDetails;
              onChange(next);
            }}
          />
          hide details
        </label>
        <HelpTip label="Help about hiding details">
          Show only the images — no text under the tiles.
        </HelpTip>
      </span>
    </span>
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
    // The browsable set: every entry that has an image, in display order.
    const gallery = entries
      .map((entry) => {
        const url = imageUrlOf(entry, imageFieldId);
        const name =
          title && typeof entry.data[title.id] === "string"
            ? (entry.data[title.id] as string)
            : entry.id.slice(0, 8);
        return url ? { entryId: entry.id, url, name } : null;
      })
      .filter((item): item is { entryId: string; url: string; name: string } => item !== null);
    return (
      <div className={`grid gap-3 ${options.columns}`}>
        {entries.map((entry) => {
          const url = imageUrlOf(entry, imageFieldId);
          const galleryIndex = gallery.findIndex((item) => item.entryId === entry.id);
          return (
            <div key={entry.id} className="relative">
              <button
                type="button"
                className="w-full overflow-hidden rounded-lg border text-left hover:shadow"
                onClick={() => onEdit(entry.id)}
              >
                {url ? (
                  <img className={`w-full object-cover ${options.imageHeight}`} src={url} alt="" />
                ) : (
                  <div
                    className={`flex w-full items-center justify-center bg-gray-100 text-2xl text-gray-300 ${options.imageHeight}`}
                  >
                    ▦
                  </div>
                )}
                {config.hideDetails !== true && (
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
                )}
              </button>
              {galleryIndex >= 0 && (
                <button
                  type="button"
                  className="absolute right-1 top-1 rounded bg-black/40 px-1.5 py-0.5 text-xs text-white hover:bg-black/60"
                  title="View full screen — arrow keys browse the gallery"
                  onClick={(event) => requestGalleryPreview(event, gallery, galleryIndex)}
                >
                  ⤢
                </button>
              )}
            </div>
          );
        })}
        {entries.length === 0 && <p className="text-gray-500 dark:text-gray-400">No entries.</p>}
      </div>
    );
  };
}

const views: ViewPlugin[] = [
  {
    kind: "gallery",
    // M43 item 8: no image field, no gallery (legacy autofields.req).
    requires: [{ kinds: ["image"] }],
    name: "Gallery",
    View: makeGalleryView({
      columns: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
      imageHeight: "h-32",
      detailFields: 0,
    }),
    ConfigEditor: ImageFieldEditor,
  },
  {
    kind: "cardgallery",
    requires: [{ kinds: ["image"] }],
    name: "Card gallery",
    View: makeGalleryView({
      columns: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
      imageHeight: "h-40",
      detailFields: 3,
    }),
    ConfigEditor: ImageFieldEditor,
  },
  {
    kind: "minicardgallery",
    requires: [{ kinds: ["image"] }],
    name: "Mini cards",
    View: makeGalleryView({
      columns: "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6",
      imageHeight: "h-20",
      detailFields: 0,
    }),
    ConfigEditor: ImageFieldEditor,
  },
  {
    kind: "cardssm",
    name: "Small cards",
    View: makeGalleryView({
      columns: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
      imageHeight: "h-24",
      detailFields: 1,
    }),
    ConfigEditor: ImageFieldEditor,
  },
  /**
   * B32 — `folder` moves here from `@simitless/view-tree`, which implemented
   * it as a tree with a 📁 icon. Legacy's folder is a tiled wall of records
   * showing each one's file, with no child expansion at all — a file browser,
   * which is what this package already builds.
   */
  {
    kind: "folder",
    // Anything downloadable makes a folder worth showing.
    requires: [{ kinds: ["file", "image", "audio", "video"] }],
    name: "Folders",
    View: FolderView,
    ConfigEditor: FolderConfigEditor,
  },
];

export default defineClientPlugin({ name: "@simitless/view-gallery", views });
