import { useState } from "react";
import type { WorkflowConfigField as ConfigField } from "../api";

/**
 * One control in a workflow action's or trigger's config editor (M45),
 * rendered from the deployment's own `configFields` rather than a
 * hard-coded per-kind form — the piece M44 P1 built the contract for and
 * left unbuilt. A third-party plugin's fields render exactly like a
 * built-in's: nothing here is more specific than what `WorkflowConfigField`
 * declares.
 */

type AppField = { id: string; name: string; tableName: string };

/** Every control keeps its value at `config[field.key]`. */
export function ConfigFieldControl({
  field,
  value,
  onChange,
  tables,
  appFields,
}: {
  field: ConfigField;
  value: unknown;
  onChange: (value: unknown) => void;
  tables: { id: string; name: string }[];
  appFields: AppField[];
}) {
  const className = "rounded border px-2 py-1 text-sm";
  const testId = `config-field-${field.key}`;

  switch (field.kind) {
    case "type":
      return (
        <select
          className={className}
          data-testid={testId}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          <option value="">
            {field.required ? `${field.label.toLowerCase()}…` : "any data type"}
          </option>
          {tables.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
      );

    case "field":
      return (
        <select
          className={className}
          data-testid={testId}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          <option value="">{field.label.toLowerCase()}…</option>
          {appFields.map((appField) => (
            <option key={appField.id} value={appField.id}>
              {appField.tableName} · {appField.name}
            </option>
          ))}
        </select>
      );

    case "url":
      return (
        <input
          className={`w-72 ${className}`}
          data-testid={testId}
          type="url"
          placeholder={field.help ?? "https://example.com/hook"}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    case "cron":
      return (
        <input
          className={`font-mono ${className}`}
          data-testid={testId}
          title={field.help ?? "cron expression (min hour day month weekday)"}
          placeholder={field.help ?? "0 9 * * *"}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    case "template":
      return field.multiline ? (
        <textarea
          className={`w-80 ${className}`}
          data-testid={testId}
          rows={4}
          placeholder={field.help}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          className={`w-80 ${className}`}
          data-testid={testId}
          placeholder={field.help ?? "e.g. {{fieldId}}"}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    case "record":
      return (
        <RecordFieldControl
          field={field}
          value={value}
          onChange={onChange}
          className={className}
          testId={testId}
        />
      );

    default:
      return (
        <input
          className={className}
          data-testid={testId}
          placeholder={field.help ?? field.label}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

/**
 * `record`: a fieldId → template-string map (createEntry/updateEntry's
 * `data`). Typed as JSON so a maker can set several fields in one control —
 * kept as free text with its own parse state, since "invalid while typing"
 * is a normal moment for a JSON editor and must not clobber `config` with a
 * parse failure.
 */
function RecordFieldControl({
  field,
  value,
  onChange,
  className,
  testId,
}: {
  field: ConfigField;
  value: unknown;
  onChange: (value: unknown) => void;
  className: string;
  testId: string;
}) {
  const [text, setText] = useState(() => JSON.stringify(value ?? {}, null, 0));
  const [invalid, setInvalid] = useState(false);

  return (
    <input
      className={`w-72 font-mono text-xs ${className} ${invalid ? "border-red-400" : ""}`}
      data-testid={testId}
      placeholder={field.help ?? '{"fieldId": "value or {{fieldId}}"}'}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        try {
          onChange(JSON.parse(event.target.value));
          setInvalid(false);
        } catch {
          setInvalid(true);
        }
      }}
    />
  );
}
