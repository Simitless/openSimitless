import { Fragment } from "react";
import {
  defineClientPlugin,
  type EntryLike,
  type FieldLike,
  HelpTip,
  type ViewConfigEditorProps,
  type ViewProps,
} from "@simitless/plugin-sdk/client";

/**
 * Discussion view (legacy discussion): entries as a chronological message
 * thread with author attribution via ViewContext.members. Threaded replies
 * (M14b): configure a self-referencing relation field as the reply field and
 * replies render indented under the message they answer.
 *
 * B32 — attachments render **in** the thread. Legacy showed a message's file
 * inline (`{{> filePreview file=file inline=true}}`); until now this view drew
 * only the body, so a photo attached to a message was invisible unless you
 * opened the record. What legacy also had and this does not is the composer's
 * upload zone: `ViewProps` has no create affordance for a view to hang one on,
 * so messages are still written through the ordinary record form.
 */

function textFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["textblock", "richtext", "text"].includes(field.kind));
}

function relationFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ["objectselect", "objectsuggest"].includes(field.kind));
}

/** The kinds `@simitless/field-files` registers — each has an inline Cell. */
const ATTACHMENT_KINDS = ["file", "image", "audio", "video"];

/**
 * Is there actually a file here? The file Cell renders an empty `<span/>` for a
 * missing value, which inside a flex row would leave a gap where a message
 * without an attachment ought to have nothing at all.
 *
 * Checked structurally rather than by importing `asFileMeta`: this view has no
 * dependency on `@simitless/field-files` and should not grow one to ask a
 * yes/no question. A URL is the only part of the shape it needs to be sure of.
 */
function hasAttachment(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { url?: unknown }).url === "string"
  );
}

function attachmentFields(fields: FieldLike[]): FieldLike[] {
  return fields.filter((field) => ATTACHMENT_KINDS.includes(field.kind));
}

/**
 * Which attachment fields a message shows.
 *
 * **Unset means all of them**, deliberately: a file already sitting on a
 * message should be visible without anybody configuring anything first, which
 * is both what legacy did (it auto-detected the type's file field) and the bug
 * this fixes — a view that silently hides data until configured is the same
 * failure in a new costume. An explicit empty list is therefore different from
 * an absent one, and means "show none".
 */
function selectedAttachmentFields(
  fields: FieldLike[],
  config: Record<string, unknown>,
): FieldLike[] {
  const available = attachmentFields(fields);
  const chosen = config.attachmentFieldIds;
  if (!Array.isArray(chosen)) return available;
  return available.filter((field) => chosen.includes(field.id));
}

function BodyFieldEditor({ config, onChange, fields }: ViewConfigEditorProps) {
  return (
    <span className="flex flex-wrap gap-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-gray-500">Message field</span>
        <select
          className="rounded border px-2 py-1"
          value={typeof config.bodyFieldId === "string" ? config.bodyFieldId : ""}
          onChange={(event) =>
            onChange({ ...config, bodyFieldId: event.target.value || undefined })
          }
        >
          <option value="">—</option>
          {textFields(fields).map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-gray-500">Reply field (threads)</span>
        <select
          className="rounded border px-2 py-1"
          value={typeof config.replyFieldId === "string" ? config.replyFieldId : ""}
          onChange={(event) =>
            onChange({ ...config, replyFieldId: event.target.value || undefined })
          }
        >
          <option value="">none (flat)</option>
          {relationFields(fields).map((field) => (
            <option key={field.id} value={field.id}>
              {field.name}
            </option>
          ))}
        </select>
      </label>
      {attachmentFields(fields).length > 0 && (
        <span className="flex items-center gap-2 text-sm">
          <span className="flex items-center gap-1 text-gray-500">
            Attachments in the thread
            <HelpTip label="Help about attachments in the thread">
              Files on a message are shown inside it. Untick one to leave it for the record form
              only. Images use the size set on the field itself, so a thumbnail that is too small
              here is changed in the field editor rather than in this view.
            </HelpTip>
          </span>
          {attachmentFields(fields).map((field) => {
            const shown = selectedAttachmentFields(fields, config).some(
              (selected) => selected.id === field.id,
            );
            return (
              <label key={field.id} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={shown}
                  onChange={(event) => {
                    // Written as an explicit list from here on: leaving it
                    // absent would mean "all", so unticking the only ticked box
                    // has to produce `[]` rather than nothing at all.
                    const current = selectedAttachmentFields(fields, config).map(
                      (selected) => selected.id,
                    );
                    const next = event.target.checked
                      ? [...new Set([...current, field.id])]
                      : current.filter((id) => id !== field.id);
                    onChange({ ...config, attachmentFieldIds: next });
                  }}
                />
                {field.name}
              </label>
            );
          })}
        </span>
      )}
    </span>
  );
}

function relativeTime(iso: string): string {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [31536000, "year"],
    [2592000, "month"],
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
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
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Add a text field to use the discussion view.
      </p>
    );
  }
  const replyField = fields.find((field) => field.id === config.replyFieldId);
  // The body field could itself be a file field on an oddly-configured type;
  // rendering it twice would be worse than not rendering it as an attachment.
  const attachments = selectedAttachmentFields(fields, config).filter(
    (field) => field.id !== bodyField.id,
  );
  const memberLabel = (userId: string | null | undefined): string =>
    (userId && context?.members?.find((member) => member.id === userId)?.label) || "Unknown";

  const ordered = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  // Threading: group replies under the message their reply field points at.
  // Messages whose target isn't in the result set render at the root level.
  const ids = new Set(ordered.map((entry) => entry.id));
  const replyTargetOf = (entry: EntryLike): string | null => {
    if (!replyField) return null;
    const value = entry.data[replyField.id];
    return typeof value === "string" && ids.has(value) && value !== entry.id ? value : null;
  };
  const roots = ordered.filter((entry) => replyTargetOf(entry) === null);
  const repliesByTarget = new Map<string, EntryLike[]>();
  for (const entry of ordered) {
    const target = replyTargetOf(entry);
    if (target) repliesByTarget.set(target, [...(repliesByTarget.get(target) ?? []), entry]);
  }

  const Message = ({ entry, depth }: { entry: EntryLike; depth: number }) => (
    <li className="flex gap-3" style={{ marginLeft: `${Math.min(depth, 6) * 1.75}rem` }}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs font-bold text-gray-600">
        {memberLabel(entry.createdBy).slice(0, 2).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1 rounded-lg border bg-gray-50/50 px-3 py-2">
        <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">
          <span className="font-semibold text-gray-600">{memberLabel(entry.createdBy)}</span> ·{" "}
          {relativeTime(entry.createdAt)} ·{" "}
          <button
            type="button"
            className="text-blue-600 hover:underline"
            onClick={() => onEdit(entry.id)}
          >
            edit
          </button>
        </p>
        <div className="text-sm">{renderCell(bodyField, entry.data[bodyField.id])}</div>
        {attachments.some((field) => hasAttachment(entry.data[field.id])) && (
          <div className="mt-2 flex flex-wrap items-start gap-2" data-testid="message-attachments">
            {attachments
              .filter((field) => hasAttachment(entry.data[field.id]))
              .map((field) => (
                <Fragment key={field.id}>{renderCell(field, entry.data[field.id])}</Fragment>
              ))}
          </div>
        )}
      </div>
    </li>
  );

  const renderThread = (entry: EntryLike, depth: number): React.ReactNode => (
    <Fragment key={entry.id}>
      <Message entry={entry} depth={depth} />
      {(repliesByTarget.get(entry.id) ?? []).map((reply) => renderThread(reply, depth + 1))}
    </Fragment>
  );

  return (
    <ul className="space-y-3">
      {roots.map((entry) => renderThread(entry, 0))}
      {ordered.length === 0 && (
        <li className="text-gray-500 dark:text-gray-400">No messages yet.</li>
      )}
    </ul>
  );
}

export default defineClientPlugin({
  name: "@simitless/view-discussion",
  views: [
    { kind: "discussion", name: "Discussion", View: DiscussionView, ConfigEditor: BodyFieldEditor },
  ],
});
