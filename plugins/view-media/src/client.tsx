import {
  defineClientPlugin,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewPlugin,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/** Media lists (legacy audiolist/videolist): one player per entry. */

function mediaFieldEditor(kind: "audio" | "video") {
  return function MediaFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
    const mediaFields = fields.filter((field) => field.kind === kind);
    return (
      <label className="flex items-center gap-2 text-sm">
        <span className="text-gray-500">{kind === "audio" ? "Audio" : "Video"} field</span>
        <select
          className="rounded border px-2 py-1"
          value={typeof config.mediaFieldId === "string" ? config.mediaFieldId : ""}
          onChange={(event) =>
            onChange({ ...config, mediaFieldId: event.target.value || undefined })
          }
        >
          <option value="">—</option>
          {mediaFields.map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </label>
    );
  };
}

function mediaUrl(entry: ViewProps["entries"][number], fieldId: string | undefined): string | null {
  if (!fieldId) return null;
  const value = entry.data[fieldId] as { url?: unknown } | undefined;
  return value && typeof value.url === "string" ? value.url : null;
}

function pickMediaField(fields: FieldLike[], config: Record<string, unknown>, kind: string) {
  const configured = typeof config.mediaFieldId === "string" ? config.mediaFieldId : undefined;
  return configured ?? fields.find((field) => field.kind === kind)?.id;
}

function makeMediaView(kind: "audio" | "video"): (props: ViewProps) => React.ReactNode {
  return function MediaView({ entries, fields, config, renderCell, onEdit }: ViewProps) {
    const mediaFieldId = pickMediaField(fields, config, kind);
    const titleField = fields.find((field) => field.id !== mediaFieldId);
    return (
      <ul className="divide-y rounded-lg border">
        {entries.map((entry) => {
          const url = mediaUrl(entry, mediaFieldId);
          return (
            <li key={entry.id} className="flex flex-wrap items-center gap-4 px-3 py-2">
              <button
                type="button"
                className="min-w-32 text-left font-medium hover:underline"
                onClick={() => onEdit(entry.id)}
              >
                {titleField
                  ? renderCell(titleField, entry.data[titleField.id])
                  : entry.id.slice(0, 8)}
              </button>
              {url ? (
                kind === "audio" ? (
                  // biome-ignore lint/a11y/useMediaCaption: arbitrary user-uploaded file — no captions track exists or could be authored for it here
                  <audio controls preload="none" className="h-8" src={url} />
                ) : (
                  // biome-ignore lint/a11y/useMediaCaption: arbitrary user-uploaded file — no captions track exists or could be authored for it here
                  <video controls preload="metadata" className="h-24 rounded" src={url} />
                )
              ) : (
                <span className="text-sm text-gray-500 dark:text-gray-400">no {kind}</span>
              )}
            </li>
          );
        })}
        {entries.length === 0 && (
          <li className="px-3 py-3 text-gray-500 dark:text-gray-400">No entries.</li>
        )}
      </ul>
    );
  };
}

const views: ViewPlugin[] = [
  {
    kind: "audiolist",
    // M43 item 8 (legacy autofields.req): the list is OF the media field.
    requires: [{ kinds: ["audio"] }],
    name: "Audio list",
    View: makeMediaView("audio"),
    ConfigEditor: mediaFieldEditor("audio"),
  },
  {
    kind: "videolist",
    requires: [{ kinds: ["video"] }],
    name: "Video list",
    View: makeMediaView("video"),
    ConfigEditor: mediaFieldEditor("video"),
  },
];

export default defineClientPlugin({ name: "@simitless/view-media", views });
