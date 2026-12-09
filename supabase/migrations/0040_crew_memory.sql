-- ARV-100: crew memory. What Dibby learns is worked out from the crew's own plans each time, so
-- only what people remove is stored. Food is each member's own picks from a fixed list (no
-- allergies or anything health-related), deleted when they leave the crew.
-- Safe to apply before the code ships: nothing reads these yet.

-- A learned fact someone in the crew removed ("area:newtown", "place:<place id>", "time:fri-evening").
create table if not exists crew_memory_hidden (
  crew_id uuid not null references crews on delete cascade,
  key text not null check (char_length(key) <= 200),
  hidden_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  primary key (crew_id, key)
);

-- Each member's food likes and dislikes for one crew. Only they change them. Tied to the
-- membership, so leaving or being removed deletes them.
create table if not exists crew_food_prefs (
  crew_id uuid not null,
  user_id uuid not null,
  likes text[] not null default '{}',
  dislikes text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (crew_id, user_id),
  foreign key (crew_id, user_id) references crew_members (crew_id, user_id) on delete cascade
);

-- No policies: service key only. Every route checks the crew rules itself.
alter table crew_memory_hidden enable row level security;
alter table crew_food_prefs enable row level security;
