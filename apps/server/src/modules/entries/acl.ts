import { ROLES } from "@simitless/core";
import {
  type CalculationConfig,
  fieldsUsed,
  formulaOf,
  parseFormula,
} from "@simitless/field-calculation";
import { type Role, roleAtLeast } from "../../auth/roles";
import type { FieldError, FieldRow } from "./validate";

/**
 * Per-field access control (legacy tools/fieldLocker), stored in the field's
 * config: `acl: { read?: Role, write?: Role }` — the minimum role required.
 * Absent keys mean every member may read/write.
 */
interface FieldAcl {
  read?: Role;
  write?: Role;
}

function aclOf(field: FieldRow): FieldAcl {
  const config = (field.config ?? {}) as { acl?: FieldAcl };
  return config.acl ?? {};
}

/**
 * Type-level access override (legacy per-type user rights): the object type's
 * own `config.acl.read/write` is the minimum role to view / mutate its records.
 * Distinct from field ACL, which gates individual columns. Absent = inherit the
 * app-level access (every member).
 */
export function typeAccessDenied(
  typeConfig: unknown,
  role: string | undefined,
  mode: "read" | "write",
): boolean {
  const acl = ((typeConfig ?? {}) as { acl?: FieldAcl }).acl;
  if (!acl) return false;
  // Writing also requires read (you can't edit what you can't see).
  const readOk = !acl.read || roleAtLeast(role, acl.read);
  if (mode === "read") return !readOk;
  const writeMin = acl.write ?? acl.read;
  return !(readOk && (!writeMin || roleAtLeast(role, writeMin)));
}

/**
 * Owner-based row permissions (legacy "own data" rights): when a type sets
 * `config.rowLevel.read/write`, members only see / mutate the records they
 * created (`entries.created_by`). Admins and above are never restricted — they
 * retain full access. This is the row-level-security primitive reused by the
 * external-portal work (M48): a portal end-user owns only their own rows.
 */
export function ownRowsOnly(
  typeConfig: unknown,
  role: string | undefined,
  mode: "read" | "write",
): boolean {
  if (roleAtLeast(role, "admin")) return false;
  const rowLevel = ((typeConfig ?? {}) as { rowLevel?: { read?: boolean; write?: boolean } })
    .rowLevel;
  if (!rowLevel) return false;
  return mode === "read" ? rowLevel.read === true : rowLevel.write === true;
}

export function canReadField(field: FieldRow, role: string | undefined): boolean {
  const minimum = aclOf(field).read;
  return !minimum || roleAtLeast(role, minimum);
}

export function canWriteField(field: FieldRow, role: string | undefined): boolean {
  const acl = aclOf(field);
  // A field you may not see is never writable, whatever `write` says.
  const minimum = acl.write ?? acl.read;
  return (!acl.read || roleAtLeast(role, acl.read)) && (!minimum || roleAtLeast(role, minimum));
}

/** The stricter of two read minimums; `undefined` means "no restriction". */
function stricter(a: Role | undefined, b: Role | undefined): Role | undefined {
  if (!a) return b;
  if (!b) return a;
  return ROLES.indexOf(a) >= ROLES.indexOf(b) ? a : b;
}

/**
 * The read minimum each field really carries, once arithmetic is accounted for.
 *
 * A calculation is a *view* of the fields it reads, so it cannot be more
 * readable than they are: `{{salary}}` returns the salary whatever the
 * calculation's own ACL says. Authoring a formula needs `schema.edit`, which is
 * an admin capability, while `acl.read` may name `owner` — so without this an
 * admin could read any owner-only column by pointing a formula at it, which is
 * the one thing `read: "owner"` exists to prevent.
 *
 * Enforcing it here rather than only at authoring time matters: it covers the
 * formulas already stored, which a validation rule added today would not.
 *
 * Inheritance is transitive (a calculation reading a calculation), so this runs
 * to a fixed point. Field counts per type are small and the loop is bounded by
 * the chain length, so this stays cheap on the read path.
 */
export function effectiveReadAcl(fields: FieldRow[]): Map<string, Role | undefined> {
  const effective = new Map<string, Role | undefined>(
    fields.map((field) => [field.id, aclOf(field).read]),
  );

  const references = new Map<string, string[]>();
  for (const field of fields) {
    if (field.kind !== "calculation") continue;
    const formula = formulaOf(field.config as CalculationConfig | null);
    if (!formula) continue;
    try {
      // A formula we cannot parse cannot be evaluated either, so it leaks
      // nothing and needs no inherited restriction.
      const tree =
        typeof formula === "string"
          ? parseFormula(formula)
          : "root" in formula
            ? formula.root
            : formula;
      references.set(field.id, fieldsUsed(tree));
    } catch {
      // Ignored deliberately — see above.
    }
  }
  if (references.size === 0) return effective;

  for (let pass = 0; pass <= references.size; pass += 1) {
    let changed = false;
    for (const [id, used] of references) {
      let minimum = effective.get(id);
      for (const reference of used) minimum = stricter(minimum, effective.get(reference));
      if (minimum !== effective.get(id)) {
        effective.set(id, minimum);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return effective;
}

/**
 * The field ids this role may not read, calculation inheritance included.
 *
 * Two callers want the same answer for different reasons. A response *scrubs*
 * these ids out of the data it returns. A query that **names** one has to be
 * refused outright instead, because there is nothing to scrub: the minimum of
 * a column is a stored value, a group key is the value itself, and a filter on
 * a hidden column answers questions about it one bit at a time. Same set, two
 * postures — which is why it lives here rather than inside the scrub.
 */
export function hiddenFieldIds(fields: FieldRow[], role: string | undefined): Set<string> {
  const effective = effectiveReadAcl(fields);
  const hidden = new Set<string>();
  for (const field of fields) {
    const minimum = effective.get(field.id);
    if (minimum !== undefined && !roleAtLeast(role, minimum)) hidden.add(field.id);
  }
  return hidden;
}

/** Strip values the role may not read (list/detail/history responses). */
export function scrubEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  role: string | undefined,
): Record<string, unknown> {
  const hidden = hiddenFieldIds(fields, role);
  if (hidden.size === 0) return data;
  const scrubbed = { ...data };
  for (const id of hidden) delete scrubbed[id];
  return scrubbed;
}

/**
 * Errors for read-only fields the payload tries to change (legacy `ro`).
 *
 * Distinct from the role ACL above: `readOnly` blocks EVERYONE, including
 * admins — it marks machine-managed or write-once data (an imported reference
 * number, an init-computed quote). Correcting one is deliberate: untick the
 * flag, fix the value, re-tick. Values may still be set at CREATE (imports,
 * defaults, init-computes); only later changes are refused, and an unchanged
 * echo of the current value passes, same as the ACL check.
 */
export function readOnlyFieldErrors(
  fields: FieldRow[],
  previous: Record<string, unknown>,
  incoming: Record<string, unknown>,
): FieldError[] {
  const errors: FieldError[] = [];
  for (const field of fields) {
    // Enrichment values are machine-managed (fetched with provenance by the
    // server) — implicitly read-only, or the provenance could be forged.
    const flagged = (field.config as { readOnly?: unknown } | null)?.readOnly === true;
    if (!flagged && field.kind !== "enrichment") continue;
    if (!(field.id in incoming)) continue;
    if (JSON.stringify(incoming[field.id] ?? null) === JSON.stringify(previous[field.id] ?? null))
      continue;
    errors.push({ fieldId: field.id, message: `"${field.name}" is read-only` });
  }
  return errors;
}

/**
 * Errors for locked fields the payload tries to change. Only keys present in
 * `incoming` count as writes, and unchanged values pass (a full-row echo,
 * e.g. bulk update or restore, must not trip on locked-but-untouched fields).
 */
export function lockedFieldErrors(
  fields: FieldRow[],
  previous: Record<string, unknown>,
  incoming: Record<string, unknown>,
  role: string | undefined,
): FieldError[] {
  const errors: FieldError[] = [];
  for (const field of fields) {
    if (canWriteField(field, role)) continue;
    if (!(field.id in incoming)) continue;
    if (JSON.stringify(incoming[field.id] ?? null) === JSON.stringify(previous[field.id] ?? null))
      continue;
    errors.push({ fieldId: field.id, message: `"${field.name}" is locked for your role` });
  }
  return errors;
}
