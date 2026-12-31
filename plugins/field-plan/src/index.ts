import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";
import { project } from "./project";

export { addMonths, against, type PlanMonth, project } from "./project";

export const MAX_MONTHS = 36;
export const MAX_TRIAL = 12;

const number = z.number({ error: "must be a number" });

/**
 * B172 — a revenue plan: the assumptions, and not what they come to.
 *
 * What they come to is worked out where it is shown (`project`), so a record
 * holds one thing that can be right or wrong. A record with one of these *is*
 * a scenario, and naming it, copying it, sharing it and seeing who changed it
 * are what records already do.
 *
 * Shares are in percent, as they are typed.
 */
const planSchema = z.object(
  {
    start: z.string({ error: "must be a month" }),
    months: z.array(z.object({ joined: number, rate: number }), { error: "must be a list" }),
    /** What a customer pays a month. */
    price: number,
    /** Months between joining and paying in full. */
    trial: number,
    trialPaid: z.boolean(),
    /** How many of a hundred pay by the year. */
    yearly: number,
    /** How much more a month costs when it is paid by the month. */
    uplift: number,
    churn: number,
    /** Monthly revenue there already is. */
    opening: z.object({ monthly: number, yearly: number }),
    /** Who joined in the months just before, oldest first: still on trial. */
    before: z.array(number),
    /** Where what really came in is kept. */
    actual: z
      .object({ typeId: z.string(), dateFieldId: z.string(), amountFieldId: z.string() })
      .optional(),
  },
  { error: "expected a plan" },
);

export type Plan = z.infer<typeof planSchema>;

export function asPlan(value: unknown): Plan | null {
  const parsed = planSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const plan = defineFieldType({
  kind: "plan",
  name: "Revenue plan",
  operators: ["empty", "notEmpty"],
  config: z.object({ currency: z.string().optional() }),
  value: planSchema,
  validate(value) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value.start)) return invalid("the start must be a month");
    if (value.months.length < 1 || value.months.length > MAX_MONTHS)
      return invalid(`a plan is 1 to ${MAX_MONTHS} months`);
    if (!Number.isInteger(value.trial) || value.trial < 0 || value.trial > MAX_TRIAL)
      return invalid(`a trial is 0 to ${MAX_TRIAL} months`);
    if (value.before.length > MAX_TRIAL) return invalid("too many months before the start");
    const shares = [value.yearly, value.churn, ...value.months.map((month) => month.rate)];
    if (shares.some((share) => share < 0 || share > 100))
      return invalid("a share is between 0 and 100");
    const amounts = [
      value.price,
      value.uplift,
      value.opening.monthly,
      value.opening.yearly,
      ...value.before,
      ...value.months.map((month) => month.joined),
    ];
    if (amounts.some((amount) => amount < 0)) return invalid("nothing in a plan can be negative");
    return valid;
  },
  deserialize(raw) {
    try {
      return asPlan(typeof raw === "string" ? JSON.parse(raw) : raw);
    } catch {
      return null;
    }
  },
  toText(value) {
    const rows = project(value);
    const last = rows.at(-1);
    return last
      ? `${value.start}, ${rows.length} months: ${Math.round(rows[0]?.recurring ?? 0)} → ${Math.round(last.recurring)} a month`
      : "";
  },
});

export default definePlugin({
  name: "@simitless/field-plan",
  version: "0.1.0",
  fieldTypes: [plan],
});
