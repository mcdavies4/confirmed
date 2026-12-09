-- Confirmed v0.9: pay another way (card, USSD, bank app via Paystack checkout)
alter table public.sales add column if not exists alt_reference text;
alter table public.sales add column if not exists alt_checkout_url text;
alter table public.sales add column if not exists paid_channel text;
create unique index if not exists sales_alt_reference_key on public.sales (alt_reference);
