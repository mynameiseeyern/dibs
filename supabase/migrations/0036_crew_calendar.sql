-- ARV-101: a private calendar link for each member of each crew, like calendar_feeds is for
-- your own plans. Tied to the membership, so it stops working the moment someone leaves or is
-- removed (the row goes with the crew_members row). Reset makes a new token.
-- Safe to apply before the code ships: nothing reads it yet.

create table if not exists crew_calendar_feeds (
  crew_id uuid not null,
  user_id uuid not null,
  token text not null unique,
  created_at timestamptz not null default now(),
  primary key (crew_id, user_id),
  foreign key (crew_id, user_id) references crew_members (crew_id, user_id) on delete cascade
);

alter table crew_calendar_feeds enable row level security;
-- No policies: only the server touches this table.
