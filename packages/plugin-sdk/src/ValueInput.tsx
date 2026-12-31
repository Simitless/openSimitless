import { type KeyboardEvent, useState } from "react";
import type { FieldLike } from "./client.js";
import { inlineEditorOf, optionsOf, typedValue } from "./inlineValue.js";

/**
 * One value of one record, changed where it is shown (B170). For the kinds
 * `inlineEditorOf` names; anything else needs the record's own form.
 */
export default function ValueInput({
  field,
  name,
  initial,
  saving,
  onSave,
  onCancel,
}: {
  field: FieldLike;
  name: string;
  initial: unknown;
  saving: boolean;
  onSave: (value: unknown) => void;
  onCancel: () => void;
}) {
  const editor = inlineEditorOf(field);
  const [draft, setDraft] = useState(
    typeof initial === "string" || typeof initial === "number" ? String(initial) : "",
  );
  const next = typedValue(editor, draft);
  const onEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") onCancel();
  };
  if (editor === "options")
    return (
      <select
        // Opened by the click that put it here; without the focus a second
        // click would be needed to reach it, and Escape would do nothing.
        // biome-ignore lint/a11y/noAutofocus: see above
        autoFocus
        className="rounded border px-1 py-0.5"
        aria-label={name}
        value={draft}
        disabled={saving}
        onKeyDown={onEscape}
        onBlur={() => !saving && onCancel()}
        onChange={(event) => {
          setDraft(event.target.value);
          onSave(event.target.value || null);
        }}
      >
        <option value="">—</option>
        {optionsOf(field).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (next !== undefined) onSave(next);
      }}
    >
      <input
        // biome-ignore lint/a11y/noAutofocus: as above
        autoFocus
        className={`w-28 rounded border px-1 py-0.5 ${next === undefined ? "border-red-500" : ""}`}
        type={editor === "date" ? "date" : "text"}
        inputMode={editor === "number" ? "decimal" : undefined}
        aria-label={name}
        aria-invalid={next === undefined}
        value={draft}
        disabled={saving}
        onKeyDown={onEscape}
        onChange={(event) => setDraft(event.target.value)}
        // Leaving a square saves it, as leaving a spreadsheet's does.
        onBlur={() => {
          if (saving) return;
          if (next === undefined || next === (initial ?? null)) onCancel();
          else onSave(next);
        }}
      />
    </form>
  );
}
