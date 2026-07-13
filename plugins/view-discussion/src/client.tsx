import {
  defineClientPlugin,
  type FieldLike,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/**
 * Discussion view (legacy discussion): entries as a chronological message
 * thread with author attribution via ViewContext.members. Threaded
 * replies arrive with per-entry comments (collaboration milestone).
 */

function textFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["textblock", "richtext", "text"].includes(field.kind));
}

function BodyFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Message field</span>
      <select
        className="rounded border px-2 py-1"
        value={typeof config.bodyFieldId === "string" ? config.bodyFieldId : ""}
        onChange={(event) => onChange({ ...config, bodyFieldId: event.target.value || undefined })}
      >
        <option value="">—</option>
        {textFields(fields).map((field) => (
          <option key={field.id} value={field.id}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function relativeTime(iso: string): string {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [31536000, "year"], [2592000, "month"], [86400, "day"], [3600, "hour"], [60, "minute"],
  ];
  for (const [size, unit] of units) {
    if (Math.abs(seconds) >= size)
      return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
        -Math.round(seconds / size),
        unit,
      );
  }
  return "just now";
}

function DiscussionView({ entries, fields, config, renderCell, onEdit, context }: ViewProps) {
  const bodyField =
    fields.find((field) => field.id === config.bodyFieldId) ?? textFields(fields)[0];
  if (!bodyField) {
    return <p className="text-sm text-gray-400">Add a text field to use the discussion view.</p>;
  }
  const memberLabel = (userId: string | null | undefined): string =>
    (userId && context?.members?.find((member) => member.id === userId)?.label) || "Unknown";

  const ordered = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <ul className="space-y-3">
      {ordered.map((entry) => (
        <li key={entry.id} className="flex gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs font-bold text-gray-600">
            {memberLabel(entry.createdBy).slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 rounded-lg border bg-gray-50/50 px-3 py-2">
            <p className="mb-1 text-xs text-gray-400">
              <span className="font-semibold text-gray-600">{memberLabel(entry.createdBy)}</span>{" "}
              · {relativeTime(entry.createdAt)} ·{" "}
              <button type="button" className="text-blue-600 hover:underline" onClick={() => onEdit(entry.id)}>
                edit
              </button>
            </p>
            <div className="text-sm">{renderCell(bodyField, entry.data[bodyField.id])}</div>
          </div>
        </li>
      ))}
      {ordered.length === 0 && <li className="text-gray-400">No messages yet.</li>}
    </ul>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-discussion",
  views: [{ kind: "discussion", name: "Discussion", View: DiscussionView, ConfigEditor: BodyFieldEditor }],
});
