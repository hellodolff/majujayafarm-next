-- Integrate harvest CRUD with population, revenue and product stock.
-- Panen & Penjualan (harvests) must not be silently separate from finance.

create or replace function public.harvest_to_sale()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.user_id', new.user_id::text, true);

  -- One live harvest reduces batch population exactly once.
  if new.birds > 0 then
    insert into public.population_movements (
      user_id, batch_id, date, type, quantity, reason
    )
    select new.user_id, new.batch_id, new.date, 'harvest', new.birds, 'harvest:' || new.id::text
    where not exists (
      select 1 from public.population_movements
      where type = 'harvest'
        and reason = 'harvest:' || new.id::text
    );
  end if;

  if new.harga_per_kg > 0 and new.net_amount > 0 then
    insert into public.sales (
      user_id, date, buyer_id, batch_id, harvest_id, product,
      quantity, unit, unit_price, gross_amount, net_amount, reference
    )
    values (
      new.user_id, new.date, new.buyer_id, new.batch_id, new.id,
      case when new.dasar_bobot = 'carcass' then 'Karkas ayam' else 'Ayam hidup' end,
      new.net_weight_kg, 'kg', new.harga_per_kg,
      new.live_weight_kg * new.harga_per_kg, new.net_amount,
      'harvest:' || new.id::text
    );

    insert into public.product_inventory_movements (
      user_id, product_name, harvest_id, type, quantity_kg, unit_price, partner_id, reference
    )
    values (
      new.user_id,
      case when new.dasar_bobot = 'carcass' then 'Karkas ayam' else 'Ayam hidup' end,
      new.id, 'in', new.net_weight_kg, new.harga_per_kg, new.buyer_id,
      'harvest:' || new.id::text
    );
  end if;

  return new;
end;
$$;

drop trigger if exists harvest_sale on public.harvests;
create trigger harvest_sale
after insert on public.harvests
for each row execute function public.harvest_to_sale();

-- Transport cost is a production cost, not a reduction of net sales.
alter table public.harvests
  add column if not exists biaya_angkut numeric(14, 2) not null default 0;

comment on table public.harvests is
  'Biological harvest + priced sale event. Inserts population_movements once, sales once, product stock once; transport stays in costs.';
