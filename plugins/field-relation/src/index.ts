import { defineFieldType, definePlugin, ENTITY_ID_RE, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

const config = z.object({
  /** The table (object type) referenced entries belong to. */
  targetTypeId: z.string().optional(),
  /**
   * B30 (legacy opts.showfullLink): label referenced records with their
   * parent's label too — "Order 1042 | Line 3" — so records of a sub-table
   * stay tellable apart when many parents use the same sub-record names.
   */
  fullPath: z.boolean().optional().catch(undefined),
});

export type RelationConfig = z.infer<typeof config>;

/**
 * Relations (legacy objectselect/multiselect/objectsuggest): stored as the
 * referenced entry id (or array of ids). Shape is validated here;
 * referential existence is enforced by the entries routes, and backlinks
 * are computed server-side from these fields' configs.
 */
function relationKind(kind: string, name: string, multiple: boolean) {
  // Both halves carry the message: without one on `z.string` a non-string item
  // reports zod's default ("expected string, received null") instead.
  const entryId = z
    .string({ error: "every reference must be an entry id" })
    .regex(ENTITY_ID_RE, { error: "every reference must be an entry id" });
  return defineFieldType({
    kind,
    name,
    // "Contains this record" is the only question a list of links can be asked
    // about one: `eq` compares the whole list.
    operators: multiple ? ["contains", "eq", "empty", "notEmpty"] : ["eq", "empty", "notEmpty"],
    config,
    value: multiple
      ? z.array(entryId, { error: "expected a list of references" })
      : z.string({ error: "expected an entry reference" }).regex(ENTITY_ID_RE, {
          error: "expected an entry reference",
        }),
    // Whether the field is configured at all is a rule, not a shape: it says
    // nothing about the value and everything about the field.
    validate(_value, config) {
      return typeof config.targetTypeId === "string"
        ? valid
        : invalid("no target table configured");
    },
    toText() {
      // Labels live in the referenced entries; resolved at display time.
      return "";
    },
  });
}

export default definePlugin({
  name: "@simitless/field-relation",
  version: "0.1.0",
  fieldTypes: [
    relationKind("objectselect", "Link to record", false),
    relationKind("objectsuggest", "Link to record (search)", false),
    relationKind("multiselect", "Links to records", true),
  ],
});
