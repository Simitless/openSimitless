/**
 * #12's last piece — turning a record's field locks into "who is where".
 *
 * The avatar stack knows who is on the record; B44's 🔒 chips know which
 * fields are held. Each sits beside the other half of the answer, and on a
 * twenty-field form the reader has to hunt between them. This joins the two,
 * keyed the way the stack reads people: `userId → the field they are in`,
 * absent for anybody who is only reading.
 *
 * Pure, because the interesting part is the tie-break rather than the loop.
 * A lock outlives its holder's blur by up to its 30s TTL — that expiry is
 * what frees a field when a tab dies mid-edit — so one person can honestly
 * hold two fields at once. Naming the first in FORM order is the only choice
 * that matches what a reader scanning the form would find first, and unlike
 * "whichever key the object happened to enumerate first" it says the same
 * thing on every render.
 */
export function presenceActivity(
  locks: Record<string, string>,
  fields: { id: string; name: string }[],
): Record<string, string> {
  const activity: Record<string, string> = {};
  for (const field of fields) {
    const holder = locks[field.id];
    if (holder && !(holder in activity)) activity[holder] = field.name;
  }
  return activity;
}
