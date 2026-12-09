-- Bills in other currencies: a receipt keeps the currency it was started in, for the plan's first
-- bill (after that, every bill uses the plan's). Bills already have a currency column (default AUD).
-- Safe to apply before the code ships: existing rows and older code get AUD.

alter table receipts add column if not exists currency text not null default 'AUD'
  check (currency ~ '^[A-Z]{3}$');
