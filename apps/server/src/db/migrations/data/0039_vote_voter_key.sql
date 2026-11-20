-- B105 — who cast a vote is a keyed hash, not an account.
--
-- `entry_votes.user_id` held the voter's account id in the clear, so anybody
-- reading the table, a backup or an export of it could list who voted which
-- way on what. It becomes `voter`: an HMAC under the server's secret over the
-- workspace, the field and the user (apps/server/src/modules/votes.ts).
--
-- The rows that are there are deleted rather than converted. SQL cannot
-- compute the key (it needs the server's secret, and an HMAC needs an
-- extension these migrations may not create), and a row left as it is would
-- keep an account id on file under a column that says it holds none. Nothing
-- is lost from the records: the tally lives in the record itself and is moved
-- by the difference when somebody votes, never recounted from this table. The
-- cost is that somebody who had voted can vote once more.
DELETE FROM entry_votes;
ALTER TABLE entry_votes RENAME COLUMN user_id TO voter;
ALTER TABLE entry_votes ALTER COLUMN voter TYPE text;
