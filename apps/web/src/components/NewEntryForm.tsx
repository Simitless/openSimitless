import { localZone } from "@simitless/plugin-sdk";
import type { ComponentProps } from "react";
import { useMemo } from "react";
import { defaultsOf } from "../fieldText";
import EntryFormPanel from "./EntryFormPanel";

/**
 * The form for a record that does not exist yet: `EntryFormPanel`, started
 * with each field's default.
 *
 * A component rather than a value the caller computes, for one reason. A
 * default can be "today" or "now" (fieldText.ts), and a list is a screen
 * people leave up: worked out when the fields loaded, Tuesday's list would
 * still be offering Tuesday on Wednesday morning. This mounts when the form
 * opens, so the clock is read then.
 *
 * Memoised, because the form treats a new `initial` object as "the record
 * changed underneath you" and folds it into what has been typed — a fresh one
 * on every render would do that on every keystroke.
 *
 * `userId` is who a "whoever makes the record" default names. The public
 * forms leave it out: the server has nobody to name for them either, and the
 * form must not show a value the save would not keep.
 */
export default function NewEntryForm({
  userId = null,
  given,
  ...form
}: Omit<ComponentProps<typeof EntryFormPanel>, "initial"> & {
  userId?: string | null;
  /** What is already known of it, over the defaults. The same object between renders. */
  given?: Record<string, unknown>;
}) {
  const { fields } = form;
  const initial = useMemo(
    () => ({ ...defaultsOf(fields, { now: new Date(), zone: localZone(), userId }), ...given }),
    [fields, userId, given],
  );
  return <EntryFormPanel {...form} initial={initial} />;
}
