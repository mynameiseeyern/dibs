-- What's new (P-ARV-4): the cards the app shows once when an update is posted, and the App Store
-- version they need. Both come from the release note's header (`features:`, `min_app_version:`).
-- Updates without features get cards made from their ## sections, so old rows need nothing.
-- Safe to apply before the code ships: nothing reads these columns yet.

alter table inbox_updates add column if not exists features jsonb not null default '[]'::jsonb;
alter table inbox_updates add column if not exists min_app_version text check (min_app_version ~ '^\d+(\.\d+){0,3}$');
