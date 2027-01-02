import { Fragment, type ReactNode } from "react";
import { fieldLayout, SECTION_CLASS, SPAN_CLASS } from "../fieldLayout";
import { fieldText } from "../fieldText";

/** Kinds whose input is many controls, each with a name of its own. */
const GROUP_KINDS = new Set(["richtext", "plan", "lines"]);

/**
 * Everything around a field's input on a form: the section that starts at it,
 * its name, unit and description above, its help and any error below, and how
 * much of the row it takes.
 *
 * One component because there were two forms. The app's own (`EntryFormPanel`)
 * learned descriptions, units, widths and sections one at a time; the
 * customer portal drew its fields itself and learned none of them — so the
 * people a maker most wants to guide through a form were the ones shown bare
 * names in two fixed columns.
 *
 * ## Three rows, shared along the row
 *
 * A field is three stacked parts — heading, input, footnote — and the frame is
 * a `subgrid` over three of the form's rows. That is what lines neighbours up:
 * in a row where one field has a description and the next has none, both
 * inputs start at the same height, because the heading row is as tall as the
 * tallest heading in it. Without it each field stacked on its own and the
 * inputs sat wherever their own heading left them.
 *
 * ## A label, except around many controls
 *
 * The frame is a `<label>`, so a click on the name focuses the input and
 * `getByLabel` finds it. Rich text is the exception: its input is a toolbar of
 * buttons above an editor, and a `<label>` around that names the *first
 * button* with the whole heading — Bold was "Body I •" — while the editor
 * gets no name. There it is a group named by the heading. A revenue plan is the
 * same with thirty boxes: a click anywhere between them would go to the first.
 *
 * ## A hidden name is still a name
 *
 * `config.hideLabel` takes the heading off the screen, for a field whose
 * section heading or neighbour already says what it is. It stays in the
 * markup (`sr-only`): a control with no name at all is one a screen reader
 * announces as "edit text".
 */
export default function FieldFrame({
  field,
  error,
  tabbed = false,
  children,
}: {
  field: { id: string; name: string; kind: string; config: Record<string, unknown> };
  /**
   * The form around this draws a tab strip (`formTabs`). Where it does not —
   * the portal's form, a record being read rather than edited — a tab's title
   * is shown as a heading at the field that starts it, so the grouping a
   * maker made is not lost there, only flattened.
   */
  tabbed?: boolean;
  /** What is wrong with the value, shown under the input. */
  error?: ReactNode;
  /** The input. */
  children: ReactNode;
}) {
  const words = fieldText(field.config);
  const layout = fieldLayout(field);
  const hideLabel = field.config.hideLabel === true;
  const headingId = `field-name-${field.id}`;
  const Frame = GROUP_KINDS.has(field.kind) ? "div" : "label";
  const grouped = Frame === "div" ? ({ role: "group", "aria-labelledby": headingId } as const) : {};
  return (
    <Fragment>
      {!tabbed && layout.tab && <h3 className={SECTION_CLASS}>{layout.tab}</h3>}
      {layout.section && <h3 className={SECTION_CLASS}>{layout.section}</h3>}
      <Frame
        className={`row-span-3 grid grid-rows-subgrid gap-y-1 text-sm ${SPAN_CLASS[layout.width]}`}
        {...grouped}
      >
        {/* Always a grid item, even with nothing to show: the three parts are
            placed by position, and a missing first one would put the input in
            the heading's row. */}
        <span className="block">
          <span className={hideLabel ? "sr-only" : "block"} id={headingId}>
            <span className="text-gray-500">
              {field.name}
              {words.unit && (
                <span className="ml-1 text-gray-500 dark:text-gray-400">({words.unit})</span>
              )}
              {field.config.required === true && (
                <span className="text-red-600 dark:text-red-400">*</span>
              )}
            </span>
            {/* Above the input rather than under it: it is read before typing,
                and under the input is where an error appears. */}
            {words.description && (
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                {words.description}
              </span>
            )}
          </span>
        </span>
        <div>{children}</div>
        <div>
          {words.help && <p className="text-xs text-gray-500 dark:text-gray-400">{words.help}</p>}
          {error}
        </div>
      </Frame>
    </Fragment>
  );
}
