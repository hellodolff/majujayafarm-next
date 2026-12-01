-- Optional demo data for the ledger/metrics layer.
-- Run after db/seed.sql: npm run db:seed:poultry

do $$
declare
  uid uuid;
  b1 uuid; b2 uuid; layer uuid;
  item uuid;
  strain_broiler uuid; strain_layer uuid;
begin
  select id into uid from public.users order by created_at limit 1;
  if uid is null then
    raise notice 'No app user yet. Sign up first.';
    return;
  end if;
  select id into b1 from public.batches where user_id = uid and code = 'BTH-2026-001';
  select id into b2 from public.batches where user_id = uid and code = 'BTH-2026-002';
  select id into layer from public.batches where user_id = uid and code = 'BTH-2025-014';
  select id into item from public.inventory_items where user_id = uid order by quantity desc limit 1;
  if b1 is null then
    raise notice 'Run db/seed.sql first.';
    return;
  end if;
  if exists (select 1 from public.population_movements where user_id = uid) then
    raise notice 'Poultry demo data already present. Skipping.';
    return;
  end if;

  perform set_config('app.user_id', uid::text, false);

  insert into public.strains (user_id, name, supplier, sex, source_name)
  values (uid, 'Ross 308', 'Hatchery Nusantara', 'mixed', 'Aviagen Ross Broiler Handbook 2025')
  returning id into strain_broiler;
  insert into public.strains (user_id, name, supplier, sex, source_name)
  values (uid, 'Hy-Line Brown Max', 'Hatchery Nusantara', 'female', 'Hy-Line Brown Max Performance Standards 2025')
  returning id into strain_layer;

  insert into public.benchmark_profiles
    (user_id, strain_id, commodity, age_from, age_to, metric, target_value, unit, source_name, source_version, kind)
  values
    (uid, strain_broiler, 'broiler', 1, 35, 'fcr', 1.60, 'ratio', 'Aviagen', '2025', 'planning_assumption'),
    (uid, strain_broiler, 'broiler', 1, 35, 'mortality', 3, '%', 'Aviagen', '2025', 'planning_assumption'),
    (uid, strain_layer, 'layer', 18, 60, 'fcr_egg', 2.15, 'kg/kg', 'Hy-Line', '2025-10', 'historical_reference'),
    (uid, strain_layer, 'layer', 19, 100, 'feed_intake', 115, 'g/hen/day', 'Hy-Line', '2025-10', 'historical_reference');

  update public.batches
     set strain_id = strain_broiler, birds_received = 4825, doa_qty = 5, birds_placed = 4820,
         effective_area_m2 = 400, housing_system = 'closed house', target_age_days = 35
   where id = b1;
  update public.batches
     set strain_id = strain_broiler, birds_received = 2962, doa_qty = 2, birds_placed = 2960,
         effective_area_m2 = 240, housing_system = 'closed house', target_age_days = 35
   where id = b2;
  update public.batches
     set strain_id = strain_layer, birds_received = 1205, doa_qty = 5, birds_placed = 1200,
         effective_area_m2 = 300, housing_system = 'open house'
   where id = layer;

  insert into public.population_movements (user_id, batch_id, date, type, quantity, reason)
  values
    (uid, b1, current_date - 21, 'placement', 4820, 'DOC placed'),
    (uid, b1, current_date - 21, 'doa', 5, 'DOA on arrival'),
    (uid, b1, current_date - 5, 'mortality', 7, 'Routine mortality'),
    (uid, b1, current_date - 2, 'mortality', 6, 'Heat stress'),
    (uid, b1, current_date - 1, 'culling', 3, 'Culled small birds'),
    (uid, b2, current_date - 10, 'placement', 2960, 'DOC placed');

  insert into public.weight_records
    (user_id, batch_id, date, age_days, sample_count, total_sample_gram, avg_weight_g, sd_g, method)
  values
    (uid, b1, current_date - 14, 7, 50, 42500, 850, 90, 'random pen sample'),
    (uid, b1, current_date - 7, 14, 50, 71000, 1420, 130, 'random pen sample'),
    (uid, b1, current_date - 1, 20, 50, 102500, 2050, 160, 'random pen sample');

  insert into public.goods_movements (user_id, date, item_id, type, quantity)
  values (uid, current_date - 5, item, 'in', 2000);

  insert into public.feed_records
    (user_id, batch_id, date, item_id, phase, given_qty_kg, returned_qty_kg, leftover_qty_kg, unit_price, recorder)
  values
    (uid, b1, current_date - 3, item, 'starter', 340, 20, 0, 9500, 'operator-1'),
    (uid, b1, current_date - 2, item, 'grower', 355, 20, 0, 9500, 'operator-1'),
    (uid, b1, current_date - 1, item, 'grower', 330, 20, 0, 9500, 'operator-1'),
    (uid, b2, current_date - 2, item, 'starter', 200, 20, 0, 9500, 'operator-2');

  insert into public.egg_productions
    (user_id, batch_id, date, total_eggs, good_eggs, cracked_eggs, dirty_eggs, floor_eggs, cull_eggs, total_weight_gram, live_population)
  values
    (uid, layer, current_date - 2, 1000, 930, 30, 20, 10, 10, 60000, 1050),
    (uid, layer, current_date - 1, 980, 910, 28, 20, 12, 10, 58800, 1048);

  insert into public.harvests
    (user_id, batch_id, date, birds, live_weight_kg, carcass_kg, grade, harvest_cost)
  values (uid, layer, current_date - 30, 500, 1000, 880, 'A', 500000);

  insert into public.product_inventory_movements
    (user_id, product_name, type, quantity_kg, unit_price)
  values (uid, 'Frozen broiler carcass', 'in', 880, 32000);

  insert into public.sales
    (user_id, date, buyer_id, product, quantity, unit, unit_price, gross_amount, net_amount)
  select uid, current_date - 29, p.id, 'Frozen broiler carcass', 880, 'kg', 32000, 28160000, 28160000
    from public.partners p where p.user_id = uid and p.type = 'buyer' limit 1;

  insert into public.cost_allocations (user_id, batch_id, basis, period_start, period_end, amount)
  values (uid, b1, 'bird_days', current_date - 21, current_date - 1, 1200000);

  insert into public.financial_transactions (user_id, date, account, direction, amount, description)
  values
    (uid, current_date - 20, 'Cash', 'debit', 9500000, 'Feed purchase'),
    (uid, current_date - 29, 'Bank', 'credit', 28160000, 'Product sale');

  insert into public.budget_simulations (user_id, name, commodity, scenario, assumptions, outputs, version)
  values
    (uid, 'Conservative broiler cycle', 'broiler', 'conservative',
     '{"population":5000,"mortalityRate":4,"cullingRate":2,"feedPrice":10000}'::jsonb,
     '{"status":"planning_assumption"}'::jsonb, '1.0');
end $$;
