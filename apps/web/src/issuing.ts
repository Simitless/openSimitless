/**
 * B179 — a table whose records are issued: given a number, and fixed from then
 * on. The rule is the server's (`modules/entries/issued.ts`); this is what the
 * screens need of it, so as not to offer what would be refused.
 */
export interface Issuing {
  numberFieldId: string;
  dateFieldId?: string;
  prefix?: string;
  pad?: number;
  start?: number;
  open?: string[];
}

export function issuingOf(config: Record<string, unknown> | null | undefined): Issuing | null {
  const rule = config?.issuing as Issuing | undefined;
  return typeof rule?.numberFieldId === "string" && rule.numberFieldId ? rule : null;
}

/** The number a record was issued under, or null when it has not been. */
export function issuedAs(
  issuing: Issuing | null,
  data: Record<string, unknown> | undefined,
): string | null {
  const number = issuing ? data?.[issuing.numberFieldId] : undefined;
  return typeof number === "string" && number !== "" ? number : null;
}

/** The fields a form for the record offers: all but the number, or the open ones. */
export function fillable<F extends { id: string; kind: string }>(
  issuing: Issuing | null,
  number: string | null,
  fields: F[],
): F[] {
  if (!issuing) return fields;
  if (number === null) return fields.filter((field) => field.id !== issuing.numberFieldId);
  return fields.filter(
    (field) => issuing.open?.includes(field.id) === true && field.kind !== "calculation",
  );
}

/** The next number as the rule would write it, for the maker who is writing the rule. */
export function exampleNumber(issuing: Issuing, year: number): string {
  const prefix = (issuing.prefix ?? "").replaceAll("{year}", String(year));
  return `${prefix}${String(issuing.start ?? 1).padStart(issuing.pad ?? 4, "0")}`;
}
