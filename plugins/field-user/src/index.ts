import {
  definePlugin,
  invalid,
  valid,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

// Typed id (prefix_base32, TypeID) or a legacy bare UUID — both are valid
// user references; existence/authorisation is the server's job.
const UUID_RE = /^([a-z]{2,4}_[0-9a-hjkmnp-tv-z]{26}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/**
 * User references (legacy userselect/userstags): stored as user id(s).
 * Membership of the referenced user is not re-checked on write — display
 * resolves through the members lookup, unknown ids render as ids.
 */
function userKind(kind: string, name: string, multiple: boolean): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["eq", "empty", "notEmpty"],
    validate(value: FieldValue) {
      if (multiple) {
        if (!Array.isArray(value)) return invalid("expected a list of users");
        if (!value.every((id) => typeof id === "string" && UUID_RE.test(id)))
          return invalid("every item must be a user id");
        return valid;
      }
      if (typeof value !== "string" || !UUID_RE.test(value)) return invalid("expected a user id");
      return valid;
    },
    toText() {
      return "";
    },
  };
}

export default definePlugin({
  name: "@simitless/field-user",
  version: "0.1.0",
  fieldTypes: [userKind("userselect", "User", false), userKind("userstags", "Users", true)],
});
