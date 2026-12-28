-- The painted scene a host picked for the plan page (packages/shared/src/scenes.ts). Null: it matches
-- the plan's kind and title. Safe to apply before or after the code ships: a missing column reads as
-- null, and only picking a scene needs it.
alter table plans add column if not exists scene text check (char_length(scene) <= 20);
