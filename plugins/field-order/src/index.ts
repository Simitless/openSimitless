import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

/** Manual ordering index (legacy `order`): an integer users rearrange by. */
export default definePlugin({
  name: "@simitless/field-order",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "order",
      name: "Order",
      operators: ["eq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
      config: z.object({}),
      value: z.number({ error: "expected an integer" }).int({ error: "expected an integer" }),
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      },
      toText(value) {
        return String(value);
      },
    }),
  ],
});
