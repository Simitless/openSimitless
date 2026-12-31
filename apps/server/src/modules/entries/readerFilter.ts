import { filterTreeSchema } from "@simitless/core";
import type { SQL } from "drizzle-orm";
import { registry } from "../../plugins";
import { filterFieldIds, translateFilterTree } from "./filters";
import type { readAccessOfType } from "./read";

/**
 * A `filterTree` query param, for a reader: translated, or the refusal.
 *
 * A field the reader cannot see cannot be filtered on either. What is left
 * after "margin is over 20" says what the margin is.
 */
export function readerFilter(
  access: Awaited<ReturnType<typeof readAccessOfType>>,
  raw: string | undefined,
  zone: string,
): { ok: true; condition: SQL | undefined } | { ok: false; status: 400 | 403; error: string } {
  if (!raw) return { ok: true, condition: undefined };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    json = null;
  }
  const parsed = filterTreeSchema.safeParse(json);
  if (!parsed.success)
    return {
      ok: false,
      status: 400,
      error: "filterTree must be a JSON {match, conditions[]} group",
    };
  const { fields } = access;
  const refused = filterFieldIds(parsed.data).find((id) => !access.canRead(id));
  if (refused) {
    const name = fields.find((field) => field.id === refused)?.name ?? refused;
    return { ok: false, status: 403, error: `you don't have access to "${name}"` };
  }
  const { condition, errors } = translateFilterTree(fields, parsed.data, registry, zone);
  if (errors.length > 0) return { ok: false, status: 400, error: errors.join("; ") };
  return { ok: true, condition: condition ?? undefined };
}
