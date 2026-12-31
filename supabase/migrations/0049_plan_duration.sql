-- How long a plan runs, in minutes (packages/shared/src/duration.ts). Null: no end time, like every
-- plan before this. Safe to apply before the code ships: nothing reads it until then, and a missing
-- column reads as null. Apply it before merging, or saving an end time fails.
alter table plans add column if not exists duration_mins integer check (duration_mins between 5 and 1440);
