import { createHmac } from "node:crypto";

/**
 * Votes: a tally in the record, and each person's own vote beside it (B105).
 *
 * ## The field holds the tally
 *
 * A vote field's value is a whole number: the votes for, less the votes
 * against. That is what a column, a sort, a filter and a chart want from it,
 * and it is what legacy's cumulative vote held.
 *
 * ## Each person has one vote
 *
 * Up, down, or none, kept in `entry_votes` so that it can be changed and so
 * that it is counted once however many times it is pressed. It is theirs to
 * read back ("my vote") and nobody else's to read at all: no route lists who
 * voted.
 *
 * ## The tally moves by the difference
 *
 * When somebody votes, the record's number is moved by the difference between
 * their old vote and their new one, under the record's lock. It is *not*
 * recounted from the votes on file, which is what this did before, and the
 * difference matters as soon as the number has a history the table does not
 * know: a tally that came in with an import, or that an editor corrected.
 * Recounting replaced forty imported votes with the one just cast.
 *
 * So the two are allowed to disagree, on purpose. The number in the record is
 * the truth about the tally; the table is only each person's current vote.
 *
 * ## Who voted is a key, not an account
 *
 * What is stored for the voter is an HMAC under the server's secret. A plain
 * hash of the user's id would look anonymous and not be: a workspace has a
 * few dozen accounts, and anybody holding the table can hash each id and see
 * which rows they match. Without the secret that cannot be done.
 *
 * It is pseudonymous rather than anonymous, and should not be described as
 * more. The running server can still tell whether a given person has voted;
 * it has to, to let them change their mind. What the key protects is the
 * table read without the server: a dump, a backup, an export, a curious
 * operator with a database client.
 *
 * The key is per field, not per record, and not only per person. Per person
 * alone would let somebody line up one voter's votes across every question
 * in the workspace. Per record as well would make "remove this person's
 * votes" a walk over every record there is.
 */

/**
 * The stored name of one person voting on one field.
 *
 * The three parts are joined with a character none of them contains, so a
 * field and a user whose ids happen to run together cannot produce another
 * pair's key.
 */
export function voterKey(
  secret: string,
  workspaceId: string,
  fieldId: string,
  userId: string,
): string {
  return createHmac("sha256", secret)
    .update(`vote\n${workspaceId}\n${fieldId}\n${userId}`)
    .digest("hex");
}

/**
 * The tally after one person changes their vote from `previous` to `next`.
 *
 * `stored` is whatever the record holds. Anything that is not a whole number
 * (nothing yet, or something an old import left) counts as no votes.
 */
export function movedTally(stored: unknown, previous: number, next: number): number {
  const tally = typeof stored === "number" && Number.isInteger(stored) ? stored : 0;
  return tally + next - previous;
}
