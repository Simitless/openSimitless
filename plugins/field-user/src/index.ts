import { defineFieldType, definePlugin, ENTITY_ID_RE } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * User references (legacy userselect/userstags): stored as user id(s).
 * Membership of the referenced user is not re-checked on write — display
 * resolves through the members lookup, unknown ids render as ids.
 */
function userKind(kind: string, name: string, multiple: boolean) {
  // An id's shape cannot be changed by a maker, so it belongs in the schema —
  // unlike a configured option list, which can be edited under stored values.
  // Both halves carry the message: without one on `z.string` a non-string item
  // reports zod's default ("expected string, received number") instead.
  const userId = z
    .string({ error: "expected a user id" })
    .regex(ENTITY_ID_RE, { error: "expected a user id" });
  return defineFieldType({
    kind,
    name,
    operators: ["eq", "empty", "notEmpty"],
    config: z.object({}),
    value: multiple
      ? z.array(userId, { error: "expected a list of users" })
      : z.string({ error: "expected a user id" }).regex(ENTITY_ID_RE, {
          error: "expected a user id",
        }),
    toText() {
      return "";
    },
  });
}

export default definePlugin({
  name: "@simitless/field-user",
  version: "0.1.0",
  fieldTypes: [userKind("userselect", "User", false), userKind("userstags", "Users", true)],
});
