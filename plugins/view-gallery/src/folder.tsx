import {
  displayColorOf,
  type FieldLike,
  HelpTip,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/**
 * B32 — the `folder` view, as legacy actually had it.
 *
 * It had been implemented as a tree with a 📁 for an icon, which is a
 * different feature wearing the right name. Legacy's `folder.html` gates on
 * `has type.sub` (does the table have columns) and renders **one tile per
 * record** from `dataContent` — a `tiled-wall` of cards, each showing that
 * record's file: an image thumbnail when the file is an image, and a
 * **file-type icon** otherwise (`FileTools.getIcon(file.key)`). There is no
 * child expansion anywhere in it. A file browser, not a hierarchy.
 *
 * The tree view keeps `tree`, which genuinely is one.
 */

interface FileValue {
  url: string;
  name: string;
  mime?: string;
  thumb?: { url: string };
}

/** The kinds `@simitless/field-files` registers. */
const FILE_KINDS = ["file", "image", "audio", "video"];

export function fileFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => FILE_KINDS.includes(field.kind));
}

function asFile(value: unknown): FileValue | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Partial<FileValue>;
  return typeof candidate.url === "string" && typeof candidate.name === "string"
    ? (candidate as FileValue)
    : null;
}

/**
 * A glyph for a file that has no picture of its own — legacy's
 * `FileTools.getIcon`, which mapped the storage key's extension to a Font
 * Awesome class. There is no icon font here, so the same job is done with
 * emoji: chosen off the **extension**, falling back to the MIME type, because
 * a browser-supplied MIME is frequently `application/octet-stream` for exactly
 * the formats a person most wants to recognise at a glance.
 */
export function fileGlyph(file: { name: string; mime?: string }): string {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byExtension: Record<string, string> = {
    pdf: "📕",
    doc: "📘",
    docx: "📘",
    odt: "📘",
    xls: "📗",
    xlsx: "📗",
    ods: "📗",
    csv: "📗",
    ppt: "📙",
    pptx: "📙",
    odp: "📙",
    zip: "🗜️",
    gz: "🗜️",
    tar: "🗜️",
    rar: "🗜️",
    "7z": "🗜️",
    mp3: "🎵",
    wav: "🎵",
    flac: "🎵",
    ogg: "🎵",
    mp4: "🎬",
    mov: "🎬",
    avi: "🎬",
    mkv: "🎬",
    webm: "🎬",
    txt: "📄",
    md: "📄",
    json: "📄",
    xml: "📄",
  };
  if (byExtension[extension]) return byExtension[extension];
  const mime = file.mime ?? "";
  if (mime.startsWith("image/")) return "🖼️";
  if (mime.startsWith("audio/")) return "🎵";
  if (mime.startsWith("video/")) return "🎬";
  if (mime.startsWith("text/")) return "📄";
  return "📎";
}

/** Images get a thumbnail; everything else gets its glyph. */
function isImage(file: FileValue): boolean {
  if (file.mime?.startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(file.name);
}

/**
 * B13's preview contract, with the whole folder as the browsable set so ←/→
 * step through it — which is the thing a file browser is *for*, and what
 * legacy's `siblingNav=files` did.
 */
function openPreview(
  event: React.MouseEvent,
  gallery: { url: string; name: string }[],
  index: number,
): void {
  event.stopPropagation();
  const custom = new CustomEvent("simitless:preview-file", {
    detail: { ...gallery[index], gallery, index },
    cancelable: true,
  });
  window.dispatchEvent(custom);
}

/**
 * Which field holds the file. Unset picks the first file field on the table,
 * matching legacy's `type.auto.file` — a folder view that shows nothing until
 * it is configured is not a folder view.
 */
export function pickFileField(
  fields: FieldLike[],
  config: Record<string, unknown>,
): FieldLike | undefined {
  const available = fileFields(fields);
  const chosen = available.find((field) => field.id === config.fileFieldId);
  return chosen ?? available[0];
}

export function FolderConfigEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  const available = fileFields(fields);
  return (
    <span className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
        <span className="flex items-center gap-1 text-gray-500">
          File field
          <HelpTip label="Help about the file field">
            The file each tile shows. Left unset, the first file field on the table is used, so a
            folder works before it is configured. Images show a thumbnail; everything else shows an
            icon for its format.
          </HelpTip>
        </span>
        <select
          className="rounded border px-2 py-1"
          value={typeof config.fileFieldId === "string" ? config.fileFieldId : ""}
          onChange={(event) =>
            onChange({ ...config, fileFieldId: event.target.value || undefined })
          }
        >
          <option value="">first file field</option>
          {available.map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </label>
      {available.length === 0 && (
        <span className="text-amber-600">This table has no file field yet.</span>
      )}
    </span>
  );
}

export function FolderView({ entries, fields, config, renderCell, onEdit, context }: ViewProps) {
  const fileField = pickFileField(fields, config);
  const [title] = fields;

  if (!fileField) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Add a file, image, audio or video field to use the folder view.
      </p>
    );
  }

  // The browsable set is every tile that HAS a file, in display order — so the
  // arrow keys walk the folder rather than stopping at a record somebody
  // created without attaching anything.
  const browsable = entries
    .map((entry) => {
      const file = asFile(entry.data[fileField.id]);
      return file ? { entryId: entry.id, url: file.url, name: file.name } : null;
    })
    .filter((item): item is { entryId: string; url: string; name: string } => item !== null);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6" data-testid="folder-wall">
      {entries.map((entry) => {
        const file = asFile(entry.data[fileField.id]);
        const index = browsable.findIndex((item) => item.entryId === entry.id);
        // B15 `displc`: legacy tinted the tile's border from the record's own
        // display colour (`style="border-color: {{record.displc}}"`). Border
        // only — a filled tile would fight the thumbnail it exists to show.
        const tint = displayColorOf(entry, fields, context?.typeConfig);
        return (
          <div
            key={entry.id}
            className="overflow-hidden rounded-lg border hover:shadow"
            data-testid="folder-tile"
            style={tint ? { borderColor: tint } : undefined}
          >
            <button
              type="button"
              className="flex h-24 w-full items-center justify-center bg-gray-50"
              // Clicking the picture opens the preview (legacy
              // `event_openPreviews`); clicking the caption below opens the
              // record (`event_openRecordDetailsPopup`). Two targets, two
              // intentions — a file browser is where people expect that.
              onClick={(event) => {
                if (index >= 0) openPreview(event, browsable, index);
                else onEdit(entry.id);
              }}
              title={file ? file.name : "No file on this record"}
            >
              {file && isImage(file) ? (
                <img
                  className="h-full w-full object-cover"
                  src={file.thumb?.url ?? file.url}
                  alt={file.name}
                />
              ) : (
                <span className="text-4xl" aria-hidden="true">
                  {file ? fileGlyph(file) : "▦"}
                </span>
              )}
            </button>
            <div className="p-2">
              <button
                type="button"
                className="block w-full truncate text-left text-xs font-medium hover:underline"
                onClick={() => onEdit(entry.id)}
              >
                {title ? renderCell(title, entry.data[title.id]) : entry.id.slice(0, 8)}
              </button>
              {file && (
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">{file.name}</p>
              )}
            </div>
          </div>
        );
      })}
      {entries.length === 0 && (
        <p className="text-gray-500 dark:text-gray-400">This folder is empty.</p>
      )}
    </div>
  );
}
