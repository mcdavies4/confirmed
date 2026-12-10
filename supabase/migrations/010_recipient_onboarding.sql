-- New Confirmed merchants use recipient-only Bachs accounts.
-- Existing merchants remain on their current direct-charge model.
alter table public.sellers
  add column if not exists bachs_payment_model text not null default 'direct'
    check (bachs_payment_model in ('direct', 'destination')),
  add column if not exists bachs_transfers_status text;

alter table public.sales
  add column if not exists bachs_charge_model text not null default 'direct'
    check (bachs_charge_model in ('direct', 'destination'));

create index if not exists sellers_bachs_payment_model_idx
  on public.sellers (bachs_payment_model);
