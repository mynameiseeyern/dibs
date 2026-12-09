-- ARV-87: "Which day works?" over a date range. The host puts up a range (up to 3 weeks) instead
-- of a few days; every day starts as fine and people cross out the days they can't make.
-- A plan has either days up (plan_times) or a range, never both. Going with a day clears it.
-- Safe to apply before the code ships: nothing reads these yet.

create table if not exists when_ranges (
  plan_id uuid primary key references plans on delete cascade,
  first_day date not null,
  last_day date not null,
  created_at timestamptz not null default now(),
  check (last_day >= first_day and last_day - first_day < 21)
);

-- One row per person who's answered. `crossed` is the days they can't make; empty means any day.
create table if not exists when_range_answers (
  plan_id uuid not null references when_ranges on delete cascade,
  member_id uuid not null references plan_members on delete cascade,
  crossed date[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (plan_id, member_id)
);

-- No policies: service key only. Everything goes through server actions that check planAccess.
alter table when_ranges enable row level security;
alter table when_range_answers enable row level security;

-- Live pages re-fetch when someone answers (0025_live_pings).
drop trigger if exists ping_plan on public.when_ranges;
create trigger ping_plan after insert or update or delete on public.when_ranges for each row execute function public.ping_plan();
drop trigger if exists ping_plan on public.when_range_answers;
create trigger ping_plan after insert or update or delete on public.when_range_answers for each row execute function public.ping_plan();
