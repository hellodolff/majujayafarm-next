-- Optional demo data for the first registered app user.
-- Run with: npm run db:seed

do $$
declare
  uid uuid;
  c1 uuid; c2 uuid; c3 uuid;
  cg1 uuid; cg2 uuid;
  b1 uuid; b2 uuid; b3 uuid;
  sup uuid; buyer uuid;
  it1 uuid; it2 uuid; it3 uuid;
begin
  select id into uid from public.users order by created_at limit 1;
  if uid is null then
    raise notice 'No app user yet. Sign up first, then rerun this file.';
    return;
  end if;
  if exists (select 1 from public.commodities where user_id = uid) then
    raise notice 'Seed data already present for this user. Skipping.';
    return;
  end if;
  perform set_config('app.user_id', uid::text, false);

  insert into public.commodities (user_id, name, code, description)
  values (uid, 'Ayam Broiler', 'AYM', 'Broiler for meat production') returning id into c1;
  insert into public.commodities (user_id, name, code, description)
  values (uid, 'Itik', 'ITK', 'Layer and meat ducks') returning id into c2;
  insert into public.commodities (user_id, name, code, description)
  values (uid, 'Kambing', 'KBG', 'Goat farming') returning id into c3;

  insert into public.partners (user_id, name, type, phone, address)
  values (uid, 'CV Pakan Nusantara', 'supplier', '0812-1111-2222', 'Jl. Utama No. 10') returning id into sup;
  insert into public.partners (user_id, name, type, phone, address)
  values (uid, 'Pasar Segar Abadi', 'buyer', '0813-3333-4444', 'Jl. Niaga No. 5') returning id into buyer;

  insert into public.cages (user_id, name, code, commodity_id, capacity, location)
  values (uid, 'Kandang A1', 'A1', c1, 5000, 'Blok Utara') returning id into cg1;
  insert into public.cages (user_id, name, code, commodity_id, capacity, location)
  values (uid, 'Kandang B2', 'B2', c1, 3000, 'Blok Selatan') returning id into cg2;

  insert into public.batches (user_id, code, commodity_id, cage_id, initial_population, current_population, start_date, status, supplier_id)
  values (uid, 'BTH-2026-001', c1, cg1, 5000, 4820, current_date - 21, 'active', sup) returning id into b1;
  insert into public.batches (user_id, code, commodity_id, cage_id, initial_population, current_population, start_date, status, supplier_id)
  values (uid, 'BTH-2026-002', c1, cg2, 3000, 2960, current_date - 10, 'active', sup) returning id into b2;
  insert into public.batches (user_id, code, commodity_id, cage_id, initial_population, current_population, start_date, status, supplier_id)
  values (uid, 'BTH-2025-014', c2, null, 1200, 0, current_date - 60, 'harvested', sup) returning id into b3;

  insert into public.maintenance (user_id, cage_id, date, activity, cost)
  values (uid, cg1, current_date - 5, 'Cleaning and disinfectant', 350000);
  insert into public.maintenance (user_id, cage_id, date, activity, cost)
  values (uid, cg2, current_date - 3, 'Ventilation check', 120000);

  insert into public.daily_inputs (user_id, date, batch_id, temperature, humidity, mortality)
  values
    (uid, current_date - 3, b1, 31.5, 68, 4),
    (uid, current_date - 2, b1, 32.1, 65, 6),
    (uid, current_date - 1, b1, 30.8, 70, 3),
    (uid, current_date - 3, b2, 31.0, 67, 2),
    (uid, current_date - 1, b2, 30.5, 72, 1);

  insert into public.feed_consumption (user_id, date, batch_id, quantity_kg)
  values
    (uid, current_date - 3, b1, 320),
    (uid, current_date - 2, b1, 335),
    (uid, current_date - 1, b1, 310),
    (uid, current_date - 2, b2, 180),
    (uid, current_date - 1, b2, 195);

  insert into public.weighings (user_id, date, batch_id, sample_count, average_weight_kg)
  values
    (uid, current_date - 14, b1, 50, 0.85),
    (uid, current_date - 7, b1, 50, 1.42),
    (uid, current_date - 1, b1, 50, 2.05),
    (uid, current_date - 2, b2, 30, 0.78);

  insert into public.death_losses (user_id, date, batch_id, quantity, cause)
  values
    (uid, current_date - 2, b1, 6, 'Heat stress'),
    (uid, current_date - 1, b2, 1, 'Unknown');

  insert into public.harvest_sales (user_id, date, batch_id, quantity, price_per_kg, buyer_id)
  values (uid, current_date - 30, b3, 2400, 28000, buyer);

  insert into public.vaccination_schedules (user_id, batch_id, vaccine_name, scheduled_date, status)
  values
    (uid, b1, 'Newcastle Disease', current_date - 12, 'done'),
    (uid, b1, 'Infectious Bronchitis', current_date + 2, 'pending'),
    (uid, b2, 'Newcastle Disease', current_date + 5, 'pending');

  insert into public.medicine_admin (user_id, date, batch_id, medicine_name, dosage, purpose)
  values (uid, current_date - 6, b1, 'Antibiotic A', '1 ml / 5 kg', 'Respiratory infection');

  insert into public.health_history (user_id, date, batch_id, condition, diagnosis, treatment)
  values (uid, current_date - 6, b1, 'Coughing', 'Respiratory infection', 'Antibiotic + ventilation improvement');

  insert into public.disease_monitoring (user_id, date, batch_id, symptoms, suspected_disease, affected_count, status)
  values (uid, current_date - 5, b1, 'Coughing, lethargy', 'CRD', 12, 'recovered');

  insert into public.inventory_items (user_id, name, category, unit, quantity, min_quantity, unit_cost)
  values (uid, 'Complete Feed Starter', 'feed', 'kg', 850, 500, 9500) returning id into it1;
  insert into public.inventory_items (user_id, name, category, unit, quantity, min_quantity, unit_cost)
  values (uid, 'Complete Feed Finisher', 'feed', 'kg', 120, 400, 9200) returning id into it2;
  insert into public.inventory_items (user_id, name, category, unit, quantity, min_quantity, unit_cost)
  values (uid, 'Vaksin Newcastle', 'vaccine', 'dosis', 200, 100, 1500) returning id into it3;

  insert into public.goods_movements (user_id, date, item_id, type, quantity, partner_id)
  values (uid, current_date - 4, it1, 'in', 1000, sup);
  insert into public.goods_movements (user_id, date, item_id, type, quantity)
  values (uid, current_date - 1, it1, 'out', 150);
  insert into public.goods_movements (user_id, date, item_id, type, quantity, partner_id)
  values (uid, current_date - 2, it3, 'in', 100, sup);

  insert into public.incomes (user_id, date, category, description, amount, batch_id, partner_id)
  values (uid, current_date - 30, 'sales', 'Harvest batch BTH-2025-014', 67200000, b3, buyer);
  insert into public.incomes (user_id, date, category, description, amount, batch_id, partner_id)
  values (uid, current_date - 10, 'other', 'Government subsidy', 2500000, null, null);

  insert into public.expenses (user_id, date, category, description, amount, partner_id)
  values
    (uid, current_date - 20, 'feed', 'Feed purchase', 9500000, sup),
    (uid, current_date - 12, 'labor', 'Worker wages', 3000000, null),
    (uid, current_date - 5, 'medicine', 'Vaccines and medicine', 780000, null),
    (uid, current_date - 2, 'other', 'Electricity and utilities', 650000, null);

  insert into public.batch_costs (user_id, date, batch_id, category, description, amount)
  values
    (uid, current_date - 20, b1, 'feed', 'Starter feed', 4200000),
    (uid, current_date - 10, b1, 'feed', 'Finisher feed', 5100000),
    (uid, current_date - 8, b1, 'medicine', 'Vaccination', 450000),
    (uid, current_date - 6, b1, 'labor', 'Daily labor', 1200000),
    (uid, current_date - 20, b2, 'feed', 'Starter feed', 2400000),
    (uid, current_date - 8, b2, 'medicine', 'Vaccination', 300000);
end $$;
