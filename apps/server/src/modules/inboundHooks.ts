import { z } from "zod";
import { idSchema } from "@simitless/core";

/**
 * Inbound webhooks: a per-table secret URL that an external system can POST
 * JSON to, creating or updating one record. The inverse of the workflow
 * `webhook` action, and the piece that makes the platform work with
 * Zapier/n8n/IFTTT/Stripe on day one — those tools all speak "POST this JSON
 * to that URL".
 *
 * Two things separate this from the B15 public create link, which is for
 * *people* filling a form:
 *
 * 1. **A mapping.** An external payload is keyed by whatever that system
 *    calls things (`email`, `customer.name`), not by this platform's field
 *    ids. The maker declares the mapping once; without it every integration
 *    would need a translation step in the middle.
 * 2. **Upsert.** A sync source resends the same record. Naming a match field
 *    turns repeated deliveries into updates instead of duplicates — the
 *    difference between an integration and a mess.
 *
 * The secret is server-minted, stored in the table's config, and revocable
 * (rotating kills the old URL). Submissions run the same validation, quota
 * and unique pipeline as every other write, and are attributed to nobody.
 */

export const HOOK_SECRET_BYTES = 24; // 32 base64url chars

export const inboundHookConfigSchema = z.object({
  /** Server-minted; the URL's authorisation. */
  secret: z.string().min(20).max(200),
  /**
   * Incoming JSON key → field id. Keys may be dot-paths (`customer.email`)
   * so a nested payload does not need reshaping before it is sent.
   */
  map: z.record(z.string().min(1).max(200), idSchema("type")).default({}),
  /**
   * Field id used to recognise a record that already exists. Absent = every
   * delivery creates a new record.
   */
  matchFieldId: idSchema("type").optional(),
});

export type InboundHookConfig = z.infer<typeof inboundHookConfigSchema>;

export function inboundHookOf(config: unknown): InboundHookConfig | null {
  const raw = (config as { inboundHook?: unknown } | null)?.inboundHook;
  const parsed = inboundHookConfigSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Read a dot-path out of a payload: `customer.email` → payload.customer.email.
 * Array indices work too (`items.0.sku`). Returns undefined when any step is
 * missing, which the caller treats as "the sender did not include it".
 */
export function valueAtPath(payload: unknown, path: string): unknown {
  let cursor: unknown = payload;
  for (const segment of path.split(".")) {
    if (cursor === null || typeof cursor !== "object") return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}

/**
 * Translate an incoming payload into field-keyed entry data.
 *
 * Unmapped keys are ignored rather than rejected: webhook senders add fields
 * to their payloads all the time, and an integration that breaks because
 * Stripe added a property would be worse than useless. Mapped keys the sender
 * omitted are simply absent, so an update leaves those fields alone.
 */
export function mapPayload(
  payload: unknown,
  map: Record<string, string>,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const [path, fieldId] of Object.entries(map)) {
    const value = valueAtPath(payload, path);
    if (value !== undefined) data[fieldId] = value;
  }
  return data;
}
