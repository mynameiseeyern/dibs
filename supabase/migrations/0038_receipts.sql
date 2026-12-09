-- ARV-33: receipt scanning. The payer snaps the receipt, Dibby reads it into items, everyone who
-- came taps what they had, and "Split it" makes an ordinary amount bill (bill_id). The photo
-- stays with it: only people on that bill (and while it's open, everyone who came) can see it,
-- and it goes when the plan's deleted.
-- Safe to apply before the code ships: nothing reads these yet.

create table if not exists receipts (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans on delete cascade,
  payer_member_id uuid not null references plan_members on delete cascade,
  title text not null check (length(title) between 1 and 80),
  photo_path text,
  total_cents int check (total_cents is null or total_cents between 1 and 1000000),
  -- Payers without a PayID on their profile (guests) add one, like on any bill.
  payid text,
  payid_name text,
  seed text not null default encode(gen_random_bytes(8), 'hex'),
  -- Whether Dibby could read it. False: the payer types the items in.
  read_ok boolean not null default false,
  bill_id uuid references bills on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists receipts_plan on receipts (plan_id);

create table if not exists receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references receipts on delete cascade,
  position int not null default 0,
  name text not null check (length(name) between 1 and 60),
  cents int not null check (cents between 0 and 1000000)
);
create index if not exists receipt_items_receipt on receipt_items (receipt_id, position);

create table if not exists receipt_claims (
  item_id uuid not null references receipt_items on delete cascade,
  member_id uuid not null references plan_members on delete cascade,
  primary key (item_id, member_id)
);

-- No policies: service key only. Everything goes through server actions that check who came.
alter table receipts enable row level security;
alter table receipt_items enable row level security;
alter table receipt_claims enable row level security;

-- Live bills pages refresh when someone taps an item (0025_live_pings). Items and claims don't
-- carry plan_id, so their changes ping through the receipt row's updated_at instead.
drop trigger if exists ping_plan on public.receipts;
create trigger ping_plan after insert or update or delete on public.receipts for each row execute function public.ping_plan();

-- Private bucket: JPEGs only (shrunk on the phone first, which drops GPS), 5 MB cap.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
