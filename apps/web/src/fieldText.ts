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
 * Text and numbers only — the kinds a maker can type into the default box.
 */
export function defaultsOf(
  fields: readonly { id: string; config: Record<string, unknown> }[],
): Record<string, unknown> {
  const initial: Record<string, unknown> = {};
  for (const field of fields) {
    const value = field.config?.defaultValue;
    if ((typeof value === "string" && value !== "") || typeof value === "number") {
      initial[field.id] = value;
    }
  }
  return initial;
}
