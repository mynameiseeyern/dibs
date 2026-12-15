-- Crew kinds: what sort of crew it is (mates, a sports team, housemates, a trip, a club, a work crew).
-- Picked when the crew is made; it only sets starting defaults (see packages/shared/src/crew-kinds.ts).
-- Safe to apply before the code ships: every crew so far is mates.

alter table crews add column if not exists kind text not null default 'mates'
  check (kind in ('mates', 'sports', 'house', 'trip', 'club', 'work'));
