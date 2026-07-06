import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

/** Manual ordering index (legacy `order`): an integer users rearrange by. */
export default definePlugin({
  name: "@simitless/field-order",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "order",
      name: "Order",
      operators: ["eq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "number" || !Number.isInteger(value))
          return invalid("expected an integer");
        return valid;
      },
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      },
      toText(value) {
        return typeof value === "number" ? String(value) : "";
      },
    },
  ],
});
