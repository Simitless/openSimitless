import { roleAtLeast, type Role } from "../../auth/roles";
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

/** Strip values the role may not read (list/detail/history responses). */
export function scrubEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  role: string | undefined,
): Record<string, unknown> {
  const hidden = fields.filter((field) => !canReadField(field, role));
  if (hidden.length === 0) return data;
  const scrubbed = { ...data };
  for (const field of hidden) delete scrubbed[field.id];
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
