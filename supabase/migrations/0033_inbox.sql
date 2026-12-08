-- P-ARV-4: the inbox. Updates from the team (posted release notes) and one thread per piece of
-- feedback, each with a status the person can follow. Accounts only.
-- Safe to apply before the code ships: nothing reads these tables yet.
--
-- Service key only, like push_tokens and calendar_feeds: RLS on, no policies. The routes check
-- that a thread belongs to the person asking (apps/web/lib/inbox-ops.ts), and /admin checks isAdmin.
-- Deleting an account deletes its threads, messages and inbox row.

create type feedback_kind as enum ('bug', 'idea', 'other');
create type feedback_status as enum ('received', 'looking', 'planned', 'fixed', 'closed');
create type inbox_from as enum ('person', 'team', 'system');

-- Posted release notes. One row per note file, so posting again changes nothing.
create table if not exists inbox_updates (
  note_id text primary key,
  title text not null,
  markdown text not null,
  posted_at timestamptz not null default now()
);

-- One row per account that has opened the inbox: when they first arrived (which updates they
-- see) and when they last read Updates (the unread dot).
create table if not exists inbox_people (
  user_id uuid primary key references auth.users on delete cascade,
  first_seen_at timestamptz not null default now(),
  updates_read_at timestamptz
);

create table if not exists feedback_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind feedback_kind not null,
  title text not null check (length(title) between 1 and 80),
  status feedback_status not null default 'received',
  -- Ee's own flag in /admin, separate from the status the person sees.
  needs_reply boolean not null default true,
  -- The update that fixed it, when a release note lists it.
  fixed_in text references inbox_updates on delete set null,
  tag text,
  linear_url text,
  last_message_at timestamptz not null default now(),
  -- The last team reply or status line, for the person's unread dot.
  last_team_at timestamptz,
  last_read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists feedback_threads_user on feedback_threads (user_id, last_message_at desc);
create index if not exists feedback_threads_needs_reply on feedback_threads (last_message_at desc) where needs_reply;

create table if not exists feedback_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references feedback_threads on delete cascade,
  "from" inbox_from not null,
  -- Kept for the hourly limit, so it counts across threads without a join.
  user_id uuid references auth.users on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  -- Screenshots in private storage (ARV-123), at most 3.
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 3),
  -- Platform, app version, OS, device, screen. Shown to Ee only.
  context jsonb not null default '{}',
  reply_to_update text references inbox_updates on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists feedback_messages_thread on feedback_messages (thread_id, created_at);
create index if not exists feedback_messages_person_recent on feedback_messages (user_id, created_at desc) where "from" = 'person';

alter table inbox_updates enable row level security;
alter table inbox_people enable row level security;
alter table feedback_threads enable row level security;
alter table feedback_messages enable row level security;
-- No policies: only the server touches these tables.
