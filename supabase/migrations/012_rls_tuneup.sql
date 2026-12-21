-- Database tune-up (Supabase advisors, Dec 2026).
-- 1) Read policies: same rules as before, but only for signed-in users, and auth.uid() is worked out once per
--    query instead of once per row. Staff's two read policies become one.
-- 2) Indexes on foreign keys that had none.
-- Behaviour is unchanged: each user still reads only their own shop's rows; all writes stay server-side.

drop policy if exists "sellers read own" on public.sellers;
create policy "sellers read own" on public.sellers for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "sales read" on public.sales;
create policy "sales read" on public.sales for select to authenticated
  using ((select auth.uid()) = seller_id or (select auth.uid()) = created_by);

drop policy if exists "staff owner read" on public.staff;
drop policy if exists "staff self read" on public.staff;
create policy "staff read" on public.staff for select to authenticated
  using ((select auth.uid()) = seller_id or (select auth.uid()) = user_id);

drop policy if exists "alerts owner read" on public.device_alerts;
create policy "alerts owner read" on public.device_alerts for select to authenticated using ((select auth.uid()) = seller_id);

drop policy if exists "bills read" on public.bills;
create policy "bills read" on public.bills for select to authenticated
  using ((select auth.uid()) = seller_id or (select auth.uid()) = created_by);

drop policy if exists "till read" on public.till_entries;
create policy "till read" on public.till_entries for select to authenticated
  using ((select auth.uid()) = seller_id or (select auth.uid()) = created_by);

drop policy if exists "closes read" on public.closes;
create policy "closes read" on public.closes for select to authenticated
  using ((select auth.uid()) = seller_id or (select auth.uid()) = user_id);

drop policy if exists "settlements owner read" on public.settlements;
create policy "settlements owner read" on public.settlements for select to authenticated using ((select auth.uid()) = seller_id);

drop policy if exists "counters owner read" on public.counters;
create policy "counters owner read" on public.counters for select to authenticated using ((select auth.uid()) = seller_id);

drop policy if exists "bachs payouts owner read" on public.bachs_payouts;
create policy "bachs payouts owner read" on public.bachs_payouts for select to authenticated using ((select auth.uid()) = seller_id);

drop policy if exists plan_payments_owner_read on public.plan_payments;
create policy plan_payments_owner_read on public.plan_payments for select to authenticated using ((select auth.uid()) = seller_id);

create index if not exists bills_created_by_idx on public.bills (created_by);
create index if not exists closes_user_id_idx on public.closes (user_id);
create index if not exists counters_current_bill_idx on public.counters (current_bill_id);
create index if not exists counters_current_sale_idx on public.counters (current_sale_id);
create index if not exists plan_payments_seller_idx on public.plan_payments (seller_id);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
create index if not exists staff_devices_seller_idx on public.staff_devices (seller_id);
create index if not exists staff_devices_user_idx on public.staff_devices (user_id);
