import { type DefaultContext, isDynamicDefault, resolveDefault } from "@simitless/plugin-sdk";

/**
 * The words a maker attaches to a field for the people filling it in: what it
 * is for, what it is measured in, and anything longer worth saying.
 *
 * Legacy had all three (`desc`, `unit`, `help`) and showed them on every form
 * and column. The v1 importer has carried them across since B36, into
 * `config.description`, `config.unit` and `config.help` — where nothing read
 * them and nothing could edit them. A field called "Weight" arrived with its
 * "kg" intact and was shown without it.
 *
 * Read through here rather than straight off `config`, because config is JSON
 * that has been through imports and templates: a value that is not a non-empty
 * string is absent, not rendered as "[object Object]".
 */
export interface FieldText {
  /** One line under the field's name: what to put here. */
  description: string | null;
  /** Shown beside the name and in the column header: kg, €, hours. */
  unit: string | null;
  /** Longer guidance, under the input. */
  help: string | null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export function fieldText(config: Record<string, unknown> | null | undefined): FieldText {
  return {
    description: text(config?.description),
    unit: text(config?.unit),
    help: text(config?.help),
  };
}

/**
 * What a new record's form starts with: each field's configured default.
 *
 * The server fills a default into any field a new record leaves empty, so
 * this changes nothing about what is stored. It changes what the person sees:
 * a form that opened blank and then saved "A1" into Shelf had made a decision
 * on their behalf without showing it. Shown, it can be read and overtyped.
 *
 * Text and numbers — the kinds a maker can type into the default box — and
 * the defaults that are worked out when the record is made (B89): "today" on
 * a date is shown as the date, in the calendar of whoever is looking, which
 * is the reason it is resolved here and not left for the server to fill.
 * `context` is the moment the form opened, not the moment the list loaded: a
 * tab left open overnight must not offer yesterday as today.
 */
export function defaultsOf(
  fields: readonly { id: string; kind: string; config: Record<string, unknown> }[],
  context: DefaultContext,
): Record<string, unknown> {
  const initial: Record<string, unknown> = {};
  for (const field of fields) {
    const configured = field.config?.defaultValue;
    if (isDynamicDefault(field.kind, configured)) {
      const value = resolveDefault(field.kind, configured, context);
      if (value !== undefined) initial[field.id] = value;
    } else if (
      (typeof configured === "string" && configured !== "") ||
      typeof configured === "number"
    ) {
      initial[field.id] = configured;
    }
  }
  return initial;
}
