-- Updates, more like Up's in-app posts: reactions on updates, upvotes on the feature requests
-- Ee puts up for votes, and the app version each update is about.
-- Safe to apply before the code ships: only new tables and new nullable columns.
--
-- Service key only, like the inbox tables: RLS on, no policies. The routes check who's asking
-- (apps/web/lib/community.ts), and /admin checks isAdmin(). Counts only are ever shown:
-- nobody sees who reacted or voted. Deleting an account deletes its reactions and votes.

-- One reaction per person per update. Which emoji are allowed lives in code
-- (@dibs/shared/community REACTIONS), so the set can change without a migration.
create table if not exists update_reactions (
  note_id text not null references inbox_updates on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  emoji text not null check (length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (note_id, user_id)
);

-- The feature requests shown in Updates for votes. Ee ticks them in /admin/requests;
-- untouched requests stay private.
create table if not exists public_requests (
  request_id uuid primary key references feature_requests on delete cascade,
  shown_at timestamptz not null default now()
);

-- One upvote per person per request.
create table if not exists request_votes (
  request_id uuid not null references feature_requests on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (request_id, user_id)
);
create index if not exists request_votes_user on request_votes (user_id);

alter table update_reactions enable row level security;
alter table public_requests enable row level security;
alter table request_votes enable row level security;

-- The app version an update is about (1.3.0), shown on its card. From the release note's
-- `version:` header, or the Version field in /admin/releases. Separate from min_app_version,
-- which is only set when the features need a new App Store build.
alter table inbox_updates add column if not exists app_version text check (app_version ~ '^\d+(\.\d+){0,3}$');
alter table releases add column if not exists app_version text check (app_version ~ '^\d+(\.\d+){0,3}$');
