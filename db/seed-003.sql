-- Align the demo harvest with the new price/deduction fields without
-- duplicating its sale (this harvest was seeded before migration 0003).

do $$
declare
  uid uuid;
  h uuid;
  buyer uuid;
begin
  select id into uid from public.users order by created_at limit 1;
  if uid is null then return; end if;
  perform set_config('app.user_id', uid::text, false);

  select id into h from public.harvests where user_id = uid order by date limit 1;
  select id into buyer from public.partners where user_id = uid and type = 'buyer' limit 1;
  if h is null then return; end if;

  update public.harvests
     set dasar_bobot = 'carcass',
         buyer_id = buyer,
         harga_per_kg = 32000,
         potongan_bobot_kg = 120,
         biaya_angkut = 500000,
         note = 'Susut proses 120 kg, harga setelah potongan'
   where id = h;

  update public.sales
     set buyer_id = buyer,
         harvest_id = h,
         gross_amount = (select live_weight_kg * harga_per_kg from public.harvests where id = h),
         net_amount = (select net_amount from public.harvests where id = h),
         reference = 'harvest:' || h::text
   where user_id = uid and harvest_id is null and product = 'Frozen broiler carcass';

  update public.product_inventory_movements
     set harvest_id = h
   where user_id = uid and product_name = 'Frozen broiler carcass' and harvest_id is null;
end $$;
