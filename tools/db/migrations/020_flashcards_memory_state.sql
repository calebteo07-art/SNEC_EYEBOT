-- Migration 020: a memory state for every flashcard
-- Run via the /db-migrate skill or the Supabase SQL editor. NOT APPLIED: written on the
-- `solo` branch, which never touches a live database. Nothing needs it to run.
--
-- FSRS (tools/flashcards/fsrs.py) keeps two numbers per card:
--   stability   days until the chance of recall falls to 90%
--   difficulty  1 (easy) to 10 (hard)
-- Without these columns `fsrs.schedule` rebuilds both from `easiness` and `interval_days`
-- on every review. That works, but `interval_days` is a whole number, so stability is
-- rounded to the day each time. Measured on 24,000 simulated reviews, at the 95th
-- percentile that costs one whole day on intervals of 1 to 3 days and 25% on intervals
-- of 4 to 14 days.
--
-- NULL means "not reviewed under FSRS yet", NEVER "no memory of this card": a NULL row is
-- read through its SM-2 columns and gets real values at its next review. Deliberately NOT
-- backfilled, for the same reason: the conversion happens at review time from columns
-- that stay in place, so a backfill would only freeze today's approximation.
--
-- Additive and nullable. `flashcard_store.get_card_states` and `update_card_schedule` ask
-- for these columns first and repeat without them if the database refuses, so the code
-- runs the same before and after this file is applied. Only FLASHCARD_SCHEDULER=fsrs
-- reads or writes them at all; under the default (SM-2) they stay NULL.

ALTER TABLE flashcards
  ADD COLUMN IF NOT EXISTS stability  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS difficulty DOUBLE PRECISION;

DO $$ BEGIN
  ALTER TABLE flashcards ADD CONSTRAINT chk_stability CHECK (stability IS NULL OR stability > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE flashcards ADD CONSTRAINT chk_difficulty
    CHECK (difficulty IS NULL OR difficulty BETWEEN 1 AND 10);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
