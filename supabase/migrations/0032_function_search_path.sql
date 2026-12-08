-- Pin search_path on the two trigger functions the Supabase security advisor flags.
alter function public.photos_cap() set search_path = public;
alter function public.one_vote_per_plan() set search_path = public;
