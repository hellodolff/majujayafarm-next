-- MAJUJAYAFARM: full harvest <-> population <-> sales synchronization.
--
-- Why this migration exists:
-- 1. Batches created from the CRUD UI never received an opening `placement`
--    movement. `refresh_batch_population()` derives current_population from the
--    ledger only, so a harvest on such a batch either zeroed the population or
--    was overwritten when the batch form saved `current_population` again.
-- 2. `harvest_to_sale()` only ran AFTER INSERT. Editing a harvest never updated
--    the sale, and deleting a harvest never removed the sale, the product stock
--    movement or the population movement. Finance therefore stayed unchanged.
--
-- This migration is idempotent: it is safe to run again.

-- ---------------------------------------------------------------------------
-- 1. Real relations between harvests and every derived row.
-- ---------------------------------------------------------------------------

alter table public.population_movements
  add column if not exists harvest_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'population_movements_harvest_id_fkey'
  ) then
    alter table public.population_movements
      add constraint population_movements_harvest_id_fkey
      foreign key (harvest_id) references public.harvests(id) on delete cascade;
  end if;
end $$;

create index if not exists population_movements_harvest_idx
  on public.population_movements (harvest_id);

-- Deleting a harvest must also delete its sale and its product stock movement.
alter table public.sales drop constraint if exists sales_harvest_id_fkey;
alter table public.sales
  add constraint sales_harvest_id_fkey
  foreign key (harvest_id) references public.harvests(id) on delete cascade;

alter table public.product_inventory_movements
  drop constraint if exists product_inventory_movements_harvest_id_fkey;
alter table public.product_inventory_movements
  add constraint product_inventory_movements_harvest_id_fkey
  foreign key (harvest_id) references public.harvests(id) on delete cascade;

-- ---------------------------------------------------------------------------
-- 2. Every batch gets one opening `placement` movement for initial_population.
-- ---------------------------------------------------------------------------

create or replace function public.batch_open_ledger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  opening numeric(12, 2);
begin
  perform set_config('app.user_id', new.user_id::text, true);

  opening := greatest(coalesce(nullif(new.initial_population, 0), new.current_population, 0), 0);

  if opening > 0 and not exists (
    select 1 from public.population_movements
    where batch_id = new.id and type = 'placement'
  ) then
    insert into public.population_movements (
      user_id, batch_id, date, type, quantity, reason, reference
    ) values (
      new.user_id, new.id, coalesce(new.start_date, current_date), 'placement', opening,
      'Opening balance', 'batch:' || new.id::text
    );
  end if;

  return new;
end;
$$;

drop trigger if exists batch_open_ledger on public.batches;
create trigger batch_open_ledger
after insert on public.batches
for each row execute function public.batch_open_ledger();

-- Editing initial_population keeps the opening movement in sync.
create or replace function public.batch_sync_opening()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.user_id', new.user_id::text, true);

  if coalesce(new.initial_population, 0) <> coalesce(old.initial_population, 0) then
    update public.population_movements
       set quantity = greatest(coalesce(new.initial_population, 0), 0)
     where batch_id = new.id
       and type = 'placement';
  end if;

  return new;
end;
$$;

drop trigger if exists batch_sync_opening on public.batches;
create trigger batch_sync_opening
after update of initial_population on public.batches
for each row execute function public.batch_sync_opening();

-- Backfill the opening movement for active batches that never had one.
insert into public.population_movements (
  user_id, batch_id, date, type, quantity, reason, reference
)
select b.user_id, b.id, coalesce(b.start_date, current_date), 'placement',
       b.initial_population, 'Opening balance (backfill)', 'batch:' || b.id::text
from public.batches b
where b.status = 'active'
  and b.initial_population > 0
  and not exists (
    select 1 from public.population_movements m
    where m.batch_id = b.id and m.type = 'placement'
  );

-- Link legacy harvest movements (old reason format) to their harvest row.
update public.population_movements m
   set harvest_id = h.id,
       reference = coalesce(m.reference, 'harvest:' || h.id::text)
  from public.harvests h
 where m.harvest_id is null
   and m.type = 'harvest'
   and m.user_id = h.user_id
   and (
     m.reason = 'harvest:' || h.id::text
     or m.reason = 'Harvest ' || h.id::text
   );

-- Backfill population movements that were never written for old harvests.
do $$
declare
  h record;
  ref text;
  available numeric(12, 2);
begin
  for h in
    select hv.*
      from public.harvests hv
     where hv.birds > 0
       and not exists (
         select 1 from public.population_movements m
         where m.type = 'harvest' and m.harvest_id = hv.id
       )
     order by hv.date, hv.created_at
  loop
    begin
      perform set_config('app.user_id', h.user_id::text, true);
      select b.current_population into available
        from public.batches b where b.id = h.batch_id;

      if coalesce(available, 0) >= h.birds then
        ref := 'harvest:' || h.id::text;
        insert into public.population_movements (
          user_id, batch_id, date, type, quantity, reason, reference, harvest_id
        ) values (
          h.user_id, h.batch_id, h.date, 'harvest', h.birds, ref, ref, h.id
        );
      else
        raise notice 'Skipping harvest % backfill: % birds > % available',
          h.id, h.birds, available;
      end if;
    exception when others then
      raise notice 'Skipping harvest % backfill: %', h.id, sqlerrm;
    end;
  end loop;
end $$;

-- Reconcile active batches that now have a ledger opening balance.
update public.batches b
   set current_population = greatest(0, led.total)::integer
  from (
    select m.batch_id,
           sum(case
                 when m.type in ('placement', 'transfer_in', 'adjustment') then m.quantity
                 else -m.quantity
               end) as total
      from public.population_movements m
     group by m.batch_id
  ) led
 where b.id = led.batch_id
   and b.status = 'active'
   and exists (
     select 1 from public.population_movements p
     where p.batch_id = b.id and p.type = 'placement'
   );

-- ---------------------------------------------------------------------------
-- 3. One function keeps harvest, population, sale and product stock in sync
--    for INSERT, UPDATE and DELETE.
-- ---------------------------------------------------------------------------

create or replace function public.harvest_to_sale()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  h public.harvests;
  ref text;
begin
  if tg_op = 'DELETE' then
    h := old;
  else
    h := new;
  end if;

  perform set_config('app.user_id', h.user_id::text, true);
  ref := 'harvest:' || h.id::text;

  -- Remove everything previously derived from this harvest. On DELETE most
  -- rows are already gone through ON DELETE CASCADE; this also cleans legacy
  -- rows that were linked only by reference text.
  delete from public.sales
   where user_id = h.user_id
     and (harvest_id = h.id or reference = ref);

  delete from public.product_inventory_movements
   where user_id = h.user_id
     and (harvest_id = h.id or reference = ref);

  delete from public.population_movements
   where user_id = h.user_id
     and type = 'harvest'
     and (harvest_id = h.id or reason = ref or reference = ref);

  if tg_op = 'DELETE' then
    return old;
  end if;

  -- Population: exactly one harvest movement per harvest row.
  if h.birds > 0 then
    insert into public.population_movements (
      user_id, batch_id, date, type, quantity, reason, reference, harvest_id
    ) values (
      h.user_id, h.batch_id, h.date, 'harvest', h.birds, ref, ref, h.id
    );
  end if;

  -- Revenue + product stock: only when the harvest is priced.
  if h.harga_per_kg > 0 and h.net_amount > 0 then
    insert into public.sales (
      user_id, date, buyer_id, batch_id, harvest_id, product,
      quantity, unit, unit_price, gross_amount, net_amount, reference
    ) values (
      h.user_id, h.date, h.buyer_id, h.batch_id, h.id,
      case when h.dasar_bobot = 'carcass' then 'Karkas ayam' else 'Ayam hidup' end,
      h.net_weight_kg, 'kg', h.harga_per_kg,
      h.live_weight_kg * h.harga_per_kg, h.net_amount, ref
    );

    insert into public.product_inventory_movements (
      user_id, product_name, harvest_id, type, quantity_kg, unit_price, partner_id, reference
    ) values (
      h.user_id,
      case when h.dasar_bobot = 'carcass' then 'Karkas ayam' else 'Ayam hidup' end,
      h.id, 'in', h.net_weight_kg, h.harga_per_kg, h.buyer_id, ref
    );
  end if;

  return new;
end;
$$;

drop trigger if exists harvest_sale on public.harvests;
create trigger harvest_sale
after insert or update or delete on public.harvests
for each row execute function public.harvest_to_sale();

comment on table public.harvests is
  'Biological harvest + priced sale event. Insert/update/delete keeps population_movements, sales and product stock in sync; transport stays a cost.';

comment on column public.population_movements.harvest_id is
  'Set for movements derived from a harvest. ON DELETE CASCADE keeps the population ledger clean.';
