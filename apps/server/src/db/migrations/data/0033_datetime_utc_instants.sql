-- B35: stored `datetime` and `startend` values become UTC instants.
--
-- Until now these columns held the wall clock somebody typed —
-- "2026-08-04T14:00" — with no zone attached. Everyone saw the same digits,
-- which means everyone saw a different moment, and there was no way to tell
-- from the value which moment was meant. Legacy stored a real instant
-- (`moment.tz(wall, displayZone).toISOString()`); this restores that.
--
-- ## The one thing this migration cannot know
--
-- A naive value does not say which zone it was typed in. Nothing in the row,
-- the field or the schema records it — that information was thrown away on
-- write, which is the bug. So the interpretation is a **deployment decision**:
--
--   ALTER DATABASE <db> SET simitless.legacy_datetime_zone = 'Europe/Paris';
--
-- Unset, it is UTC, which leaves every stored value naming the same clock
-- reading it named before — the identity transform, and the only default that
-- cannot silently move somebody's data. An operator who knows their users were
-- all in one country should set it to that zone before deploying; an operator
-- who does not know should leave it alone, because a wrong guess here is
-- indistinguishable from correct data afterwards. See OPERATIONS.md.
--
-- ## Safety
--
-- Only values matching the naive shape are touched, so a value already
-- converted is invisible to this migration and re-running it is a no-op. The
-- `date` and `time` kinds are not selected at all: a birthday has no timezone
-- and shifting one is how you land a day early west of UTC.

-- The same wall-clock-to-instant rule the application uses (plugin-sdk's
-- `wallToInstant`), because a value converted here and a value written by the
-- server tomorrow must mean the same thing.
--
-- Postgres's own `timestamp AT TIME ZONE zone` is nearly this, and differs on
-- exactly one input: the hour that repeats when the clocks go back, where it
-- resolves to the *second* occurrence and the application resolves to the
-- first. One hour a year, for one hour of data — but a migration that quietly
-- disagreed with the runtime would make the guarantee ("a wall clock resolves
-- the same way everywhere") false in the one place nobody would think to look.
--
-- `pg_temp` keeps both helpers out of the workspace schema entirely: they are
-- session-local and vanish on disconnect, so replaying this into 200 schemas
-- leaves nothing behind in any of them.
CREATE FUNCTION pg_temp.b35_offset(at_instant timestamptz, zone text) RETURNS interval AS $fn$
  SELECT (at_instant AT TIME ZONE zone) - (at_instant AT TIME ZONE 'UTC');
$fn$ LANGUAGE sql STABLE;

CREATE FUNCTION pg_temp.b35_instant(naive text, zone text) RETURNS text AS $fn$
DECLARE
  -- The wall clock read as if it were already UTC. The real instant is this
  -- shifted back by the offset in force — which is what we are solving for.
  guess timestamptz := naive::timestamp AT TIME ZONE 'UTC';
  before_offset interval;
  after_offset interval;
  candidate timestamptz;
  best timestamptz;
BEGIN
  -- Sampling a day either side brackets any transition in between.
  before_offset := pg_temp.b35_offset(guess - interval '1 day', zone);
  after_offset := pg_temp.b35_offset(guess + interval '1 day', zone);

  -- A candidate is real when the zone, at that instant, is actually at the
  -- offset used to build it.
  candidate := guess - before_offset;
  IF pg_temp.b35_offset(candidate, zone) = before_offset THEN
    best := candidate;
  END IF;
  IF after_offset <> before_offset THEN
    candidate := guess - after_offset;
    IF pg_temp.b35_offset(candidate, zone) = after_offset
       AND (best IS NULL OR candidate < best) THEN
      best := candidate;
    END IF;
  END IF;

  -- Neither real: the wall time is in a spring-forward gap and never happened.
  -- Building from the pre-transition offset lands after the jump, so 02:30
  -- reads back as 03:30 — what `moment.tz` did, and what legacy therefore
  -- stored.
  IF best IS NULL THEN
    best := guess - before_offset;
  END IF;

  -- Fixed width, so a text ORDER BY over the JSONB column still sorts
  -- chronologically — the entries list compares these as strings.
  RETURN to_char(best AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
END;
$fn$ LANGUAGE plpgsql STABLE;

DO $$
DECLARE
  -- The naive shape, and nothing else. An instant carries ".000Z" and cannot
  -- match, which is what makes this migration re-runnable.
  naive_shape CONSTANT text := '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$';
  assumed_zone text;
  f RECORD;
  table_name text;
BEGIN
  assumed_zone := coalesce(
    nullif(current_setting('simitless.legacy_datetime_zone', true), ''),
    'UTC'
  );
  -- Fail loudly on a misspelled zone rather than converting an entire
  -- deployment's history against a name Postgres quietly did not recognise.
  PERFORM now() AT TIME ZONE assumed_zone;

  FOR f IN
    SELECT
      coalesce(field.storage_key, field.id) AS key,
      field.kind AS kind,
      parent.id AS type_id
    FROM types AS field
    JOIN types AS parent ON parent.id = field.parent_id
    WHERE field.kind IN ('datetime', 'startend')
      AND parent.kind = 'object'
    ORDER BY parent.id, field.id
  LOOP
    table_name := 'ent_' || f.type_id;
    -- A type whose table is missing (created before step 5a, or already
    -- dropped) is skipped rather than aborting the whole migration.
    CONTINUE WHEN to_regclass(quote_ident(table_name)) IS NULL;

    IF f.kind = 'datetime' THEN
      EXECUTE format(
        $q$
          UPDATE %I
          SET data = jsonb_set(
            data, ARRAY[%L],
            to_jsonb(pg_temp.b35_instant(data ->> %L, %L))
          )
          WHERE data ->> %L ~ %L
        $q$,
        table_name, f.key, f.key, assumed_zone, f.key, naive_shape
      );
    ELSE
      -- A span's halves convert independently: one may already be an instant
      -- (a row half-written by a client that had been updated), and rewriting
      -- the other must not disturb it.
      EXECUTE format(
        $q$
          UPDATE %I
          SET data = jsonb_set(
            jsonb_set(
              data, ARRAY[%L, 'start'],
              CASE WHEN data -> %L ->> 'start' ~ %L
                THEN to_jsonb(pg_temp.b35_instant(data -> %L ->> 'start', %L))
                ELSE data -> %L -> 'start'
              END
            ),
            ARRAY[%L, 'end'],
            CASE WHEN data -> %L ->> 'end' ~ %L
              THEN to_jsonb(pg_temp.b35_instant(data -> %L ->> 'end', %L))
              ELSE data -> %L -> 'end'
            END
          )
          WHERE data -> %L ->> 'start' ~ %L
             OR data -> %L ->> 'end' ~ %L
        $q$,
        table_name,
        f.key, f.key, naive_shape, f.key, assumed_zone, f.key,
        f.key, f.key, naive_shape, f.key, assumed_zone, f.key,
        f.key, naive_shape, f.key, naive_shape
      );
    END IF;
  END LOOP;
END $$;
