import { defineClientPlugin } from "@simitless/plugin-sdk/client";

/**
 * A vote field in the browser (B105; the model is in
 * apps/server/src/modules/votes.ts).
 *
 * The value is the tally, and that is all either of these draws. Voting is
 * not done by writing the field: it goes through the vote route, from the
 * controls the host puts beside the tally where a record is read
 * (EntryDetail).
 *
 * So the input is not an input. It used to be two thumbs that set the field
 * to 1, 0 or -1, and a pair of +/- buttons on the other kind — which in a
 * form, or a table cell being edited, wrote one person's click over
 * everybody's count. It shows the tally now, wherever a form asks for it,
 * and changes nothing.
 */
function Tally({ value }: { value: unknown }) {
  const tally = typeof value === "number" ? value : 0;
  return (
    <span
      data-testid="vote-tally"
      className={`tabular-nums ${tally > 0 ? "text-green-600" : tally < 0 ? "text-red-600" : ""}`}
    >
      {tally > 0 ? `+${tally}` : String(tally)}
    </span>
  );
}

const tallyKind = (kind: string) => ({
  kind,
  Input: ({ value }: { value: unknown }) => <Tally value={value} />,
  Cell: ({ value }: { value: unknown }) => <Tally value={value} />,
});

export default defineClientPlugin({
  name: "@simitless/field-votes",
  fieldTypes: [tallyKind("voting"), tallyKind("cumulvote")],
});
