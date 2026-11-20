import { isHelperField } from "@simitless/plugin-sdk/client";

/**
 * The fields of a record that go on a screen (B108).
 *
 * A helper field (`config.hidden`, B15) "holds a value, shows nothing": a
 * subtotal a formula needs, a code an import carries, a flag a workflow sets.
 * B15 took it off the form and out of the table's columns, and stopped there,
 * so it was still on every other surface that lists a record's fields — the
 * record when read, a card, a gallery caption, a public page, the portal.
 * Gone while a record was edited, back when it was read.
 *
 * One function, called wherever fields are laid out by default, because the
 * failure is always the same one: a surface that was written without thinking
 * of helpers shows them. It is not a permission, and nothing here should be
 * mistaken for one — the value is still in the response this screen was drawn
 * from (see `isHelperField`).
 */
type WithConfig = { id: string; config?: Record<string, unknown> | null };

export function shownFields<F extends WithConfig>(fields: readonly F[]): F[] {
  return fields.filter((field) => !isHelperField(field.config ?? undefined));
}

/**
 * The fields a view is given: the shown ones, and any helper the view has
 * been pointed at on purpose.
 *
 * A view picks what to draw by position when nobody has told it — the first
 * field is a card's title, the first that is not the image is a gallery's
 * caption — so a helper left in the list ends up on screen by accident. But a
 * maker who groups a board by a flag a workflow sets has *chosen* that field,
 * and the board has to be able to find it. Hiding is about what is shown by
 * default, not about what a maker may use.
 *
 * "Pointed at" is read from the view's config without knowing its shape: any
 * value in it that is a field's id, alone or in a list. Every view names its
 * fields that way (`groupByFieldId`, `dateFieldId`, `visibleFieldIds`), and
 * a rule that knew each view's keys would be wrong for the next plugin.
 */
export function fieldsForView<F extends WithConfig>(
  fields: readonly F[],
  viewConfig: Record<string, unknown> | null | undefined,
): F[] {
  const named = new Set<string>();
  for (const value of Object.values(viewConfig ?? {})) {
    if (typeof value === "string") named.add(value);
    else if (Array.isArray(value))
      for (const item of value) if (typeof item === "string") named.add(item);
  }
  return fields.filter((field) => named.has(field.id) || !isHelperField(field.config ?? undefined));
}
