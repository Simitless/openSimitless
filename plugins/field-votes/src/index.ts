import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * Vote fields (B105; the reasoning is in apps/server/src/modules/votes.ts).
 *
 * Both kinds hold the same thing: a tally, the votes for less the votes
 * against, as a whole number. Each person's own vote is kept beside the
 * record, not in it, and is cast through the vote route rather than by
 * writing this field.
 *
 * Until B105 `voting` validated its value as one person's vote: -1, 0 or 1.
 * The route wrote the tally into it all the same, so the second person to
 * vote the same way left a 2 that the field's own schema refused, and the
 * record could not be saved again by anybody.
 *
 * Two kinds because legacy had two and its apps arrive with both. There
 * `voting` was a thumb, up or down, and `cumulvote` a running count; here the
 * difference is only in how the browser draws them.
 *
 * Writing the number directly is allowed (an import, an editor's correction,
 * the API): the next vote moves it from wherever it was put.
 */
const tallyKind = (kind: "voting" | "cumulvote", name: string) =>
  defineFieldType({
    kind,
    name,
    operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
    config: z.object({}),
    value: z.number({ error: "expected a whole number" }).int({ error: "expected a whole number" }),
    deserialize(raw) {
      const parsed = Number(raw);
      return Number.isInteger(parsed) ? parsed : null;
    },
    toText(value) {
      return value > 0 ? `+${value}` : String(value);
    },
  });

export default definePlugin({
  name: "@simitless/field-votes",
  version: "0.1.0",
  fieldTypes: [tallyKind("voting", "Vote"), tallyKind("cumulvote", "Cumulative votes")],
});
