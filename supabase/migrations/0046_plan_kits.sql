-- Plan kits (Linear P-ARV-7, ARV-153 to ARV-156): what a plan's kind turns on, kept off the plans row.
-- The private note is only for people going, so it lives here, where nothing that reads a plan
-- (previews, share text, Dibby) picks it up by accident. Row-level security is on with no policies:
-- only the server (service key) reads or writes these, after checking the rules in
-- packages/shared/src/plan-kits.ts. Safe to apply before the code ships: nothing reads it yet,
-- and the code treats a missing row as "nothing turned on".

create table if not exists plan_kits (
  plan_id uuid primary key references plans on delete cascade,
  features_on text[] not null default '{}',
  private_note text check (char_length(private_note) <= 500),
  details jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- The bring list: hosts add what's needed, people going call dibs.
create table if not exists bring_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  claimed_by uuid references plan_members on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists bring_items_plan on bring_items (plan_id, created_at);

alter table plan_kits enable row level security;
alter table bring_items enable row level security;
