import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

const config = z.object({
  /** ISO 4217 code, e.g. "EUR". */
  currency: z.string().optional(),
});

export type MoneyConfig = z.infer<typeof config>;

/** Stored as a plain number; the currency lives in the field config. */
export default definePlugin({
  name: "@simitless/field-money",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "money",
      name: "Money",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      config,
      value: z.number({ error: "expected an amount" }).finite({ error: "expected an amount" }),
      deserialize(raw) {
        if (typeof raw === "number") return raw;
        const parsed = Number(
          String(raw ?? "")
            .replace(/[^\d.,-]/g, "")
            .replace(",", "."),
        );
        return Number.isFinite(parsed) ? parsed : null;
      },
      toText(value, config) {
        return `${value.toFixed(2)} ${config.currency ?? ""}`.trim();
      },
    }),
  ],
});
