-- ARV-45: plan types. One-on-one, group or hosted: sets a plan's defaults (spots, plus-ones,
-- whether a bill can be a wheel spin). Its own table so plans and the store stay as they are.
-- A plan with no row is a group plan, like every plan from before.
-- Safe to apply before the code ships: nothing reads it yet.

create table if not exists plan_types (
  plan_id uuid primary key references plans on delete cascade,
  type text not null check (type in ('one_on_one', 'group', 'hosted')),
  updated_at timestamptz not null default now()
);

-- No policies: service key only. Routes and actions check who's a host themselves.
alter table plan_types enable row level security;
