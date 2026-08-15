/**
 * M48 — what "erase me" does to a portal end-user's records.
 *
 * The app maker is the data controller and the platform is the processor, so
 * an end-user must not be able to unilaterally destroy the maker's business
 * records: a supplier erasing themselves cannot take the orders they placed
 * out of the maker's books. What they CAN always end is the relationship —
 * the grant, and the link between those records and their identity.
 *
 * Hence two modes, and the safe one is the default:
 *
 * - **detach** (default): the rows survive, `created_by` is severed. They
 *   stop being attributable to a person through the platform's identity
 *   system, which is the part the platform owns. It deliberately does NOT
 *   reach personal data the maker modelled INSIDE the row — a "Customer
 *   email" field is the maker's data model and the maker's call — and the
 *   route says so rather than implying the erasure went further than it did.
 * - **delete**: the rows go. Only a maker who knows their retention
 *   obligations can choose this, so it is opt-in per app.
 *
 * Read defensively, like every other config value that has travelled
 * through exports, templates and backups: anything unrecognised means the
 * conservative mode rather than an error on the way to answering.
 */
export type ErasureMode = "detach" | "delete";

export function erasureModeOf(appConfig: unknown): ErasureMode {
  const value = (appConfig as { portalErasure?: unknown } | null)?.portalErasure;
  return value === "delete" ? "delete" : "detach";
}
