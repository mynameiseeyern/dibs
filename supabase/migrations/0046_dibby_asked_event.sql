-- Ask Dibby (P-ARV-8): a request on the ask screen goes to the AI without a chat message, so it's
-- logged as an event for /admin/usage. Same rules as the rest of the log: IDs only.
alter table events drop constraint if exists events_name_check;
alter table events add constraint events_name_check check (name in (
  'plan_created', 'plan_locked', 'member_joined', 'plan_shared', 'app_interest',
  'bill_created', 'bill_shares_set', 'share_settled',
  'gate_shown', 'gate_converted',
  'plan_link_opened', 'vote_cast', 'account_created',
  'dibby_asked'
));
