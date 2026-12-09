-- ARV-99: recurring crew plans. A crew plan can repeat (weekly, fortnightly, monthly), at the same
-- spot or with a fresh vote on last time's places. A daily job makes the next plan once the
-- current one's started, so there's always one coming up. Skipping one is calling it off.
-- Safe to apply before the code ships: nothing reads these yet.

create table if not exists crew_repeats (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references crews on delete cascade,
  -- Whoever set it up. They organise each one; it stops if they leave the crew.
  organiser_id uuid not null references auth.users on delete cascade,
  mode text not null check (mode in ('same', 'vote')),
  every text not null check (every in ('week', 'fortnight', 'month')),
  -- The plan each new one copies from (the latest), and when the latest one starts.
  last_plan_id uuid references plans on delete set null,
  current_start timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists crew_repeats_due on crew_repeats (current_start) where active;

-- Which repeat each plan belongs to. A plan is in at most one.
create table if not exists crew_repeat_plans (
  plan_id uuid primary key references plans on delete cascade,
  repeat_id uuid not null references crew_repeats on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists crew_repeat_plans_repeat on crew_repeat_plans (repeat_id);

-- No policies: service key only. Every route checks the crew rules itself.
alter table crew_repeats enable row level security;
alter table crew_repeat_plans enable row level security;
