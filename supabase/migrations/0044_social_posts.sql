-- Instagram for @dibby.social: posts queued in /admin/social, published by the daily cron
-- (apps/web/app/api/cron/social) once Ee approves them. Releases that go out get a draft post
-- made for them automatically (release_id). Rules in @dibs/shared/social.
-- Safe to apply before the code ships: only new tables and a new bucket.
--
-- Service key only, like the admin console's tables: RLS on, no policies. /admin checks isAdmin(),
-- and the cron checks CRON_SECRET.

create table if not exists social_posts (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft' check (status in ('draft', 'approved', 'publishing', 'posted', 'failed', 'skipped')),
  caption text not null default '' check (length(caption) <= 2200),
  alt_text text not null default '' check (length(alt_text) <= 1000),
  -- [{ "path": "…", "type": "image" | "video" }], in carousel order. Files are deleted from the
  -- bucket once Instagram has its own copy, so this keeps the paths only for the record.
  media jsonb not null default '[]'::jsonb,
  scheduled_for timestamptz,
  -- The release it was drafted from, so each release only ever gets one.
  release_id text unique references releases on delete set null,
  -- Instagram's container while a Reel processes, then the published post.
  ig_container_id text,
  ig_media_id text,
  permalink text,
  error text,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists social_posts_due on social_posts (status, scheduled_for);
alter table social_posts enable row level security;

-- The Instagram access token. Long-lived tokens last 60 days; the cron refreshes it, so it lives
-- here rather than in an env var (IG_ACCESS_TOKEN seeds it the first time). One row.
create table if not exists social_tokens (
  id text primary key default 'instagram' check (id = 'instagram'),
  ig_user_id text not null,
  access_token text not null,
  expires_at timestamptz,
  refreshed_at timestamptz not null default now()
);
alter table social_tokens enable row level security;

-- Private bucket. Instagram fetches each file from a short-lived signed URL. 50 MB is
-- Supabase Free's per-file cap; images must be JPEG for Instagram.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social', 'social', false, 52428800, array['image/jpeg', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;
