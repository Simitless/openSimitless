import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface RelationConfig extends FieldConfig {
  /** The table (object type) referenced entries belong to. */
  targetTypeId?: string;
}

// Typed id (prefix_base32, TypeID) or a legacy bare UUID — both are valid
// record references; existence/authorisation is the server's job.
const UUID_RE = /^([a-z]{2,4}_[0-9a-hjkmnp-tv-z]{26}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/**
 * Relations (legacy objectselect/multiselect/objectsuggest): stored as the
 * referenced entry id (or array of ids). Shape is validated here;
 * referential existence is enforced by the entries routes, and backlinks
 * are computed server-side from these fields' configs.
 */
function relationKind(kind: string, name: string, multiple: boolean): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["eq", "empty", "notEmpty"],
    validate(value: FieldValue, config: RelationConfig) {
      if (typeof config.targetTypeId !== "string") return invalid("no target table configured");
      if (multiple) {
        if (!Array.isArray(value)) return invalid("expected a list of references");
        if (!value.every((id) => typeof id === "string" && UUID_RE.test(id)))
          return invalid("every reference must be an entry id");
        return valid;
      }
      if (typeof value !== "string" || !UUID_RE.test(value))
        return invalid("expected an entry reference");
      return valid;
    },
    toText() {
      // Labels live in the referenced entries; resolved at display time.
      return "";
    },
  };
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
