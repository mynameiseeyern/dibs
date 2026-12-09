-- The admin console at /admin: feature requests pulled out of feedback, and releases written,
-- posted, emailed and shown on the public changelog from there.
-- Safe to apply before the code ships: nothing reads these tables yet.
--
-- Service key only, like the inbox tables: RLS on, no policies. Every /admin page and action
-- checks isAdmin(); the public /changelog only reads releases that are published to it.

-- ---------- Feature requests ----------

create type request_status as enum ('open', 'planned', 'building', 'shipped', 'not_doing');

create table if not exists feature_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 80),
  -- Ee's own notes. Never shown to anyone else.
  notes text not null default '' check (length(notes) <= 4000),
  status request_status not null default 'open',
  -- The Linear issue it became, e.g. ARV-140.
  linear_key text,
  linear_url text,
  -- The posted update it shipped in.
  shipped_in text references inbox_updates on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists feature_requests_status on feature_requests (status, updated_at desc);

-- Which request a feedback thread is asking for. One thread, one request; a request has many.
alter table feedback_threads add column if not exists request_id uuid references feature_requests on delete set null;
create index if not exists feedback_threads_request on feedback_threads (request_id) where request_id is not null;

-- ---------- Releases ----------

-- A release note written in /admin. `id` is the note id (e.g. 2026-12-12-crews), the same id
-- inbox_updates and release_note_sends use, so the in-app post and the email each happen once.
create table if not exists releases (
  id text primary key check (id ~ '^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$'),
  subject text not null check (length(subject) between 1 and 120),
  preheader text not null default '' check (length(preheader) <= 200),
  date date not null default (now() at time zone 'Australia/Sydney')::date,
  markdown text not null default '' check (length(markdown) <= 20000),
  -- Where it goes. Each is a choice; posting and emailing are separate buttons.
  email boolean not null default true,
  thread boolean not null default true,
  changelog boolean not null default true,
  posted_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists releases_date on releases (date desc);

alter table feature_requests enable row level security;
alter table releases enable row level security;
-- No policies: only the server touches these tables.
