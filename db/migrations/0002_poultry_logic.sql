-- MAJUJAYAFARM: ledger-based logic from Penyempurnaan_Logika_Sistem_dan_Rumus_Peternakan_Ayam.
-- Run after 0001_init.sql. Uses the same app.user_id RLS setting.

create table public.strains (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  supplier text,
  sex text,
  source_name text,
  notes text
);

create table public.benchmark_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  strain_id uuid references public.strains(id) on delete set null,
  commodity text not null,
  age_from integer,
  age_to integer,
  sex text,
  housing_system text,
  metric text not null,
  target_value numeric(14, 4) not null,
  unit text not null,
  source_name text,
  source_version text,
  effective_date date not null default current_date,
  kind text not null default 'technical_reference', -- technical_reference | historical_reference | planning_assumption
  notes text
);

create table public.population_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  date date not null default current_date,
  type text not null check (type in (
    'placement', 'doa', 'mortality', 'culling', 'live_sale',
    'harvest', 'transfer_in', 'transfer_out', 'adjustment'
  )),
  quantity numeric(12, 2) not null,
  counterparty_batch_id uuid references public.batches(id) on delete set null,
  approved boolean not null default false,
  reason text,
  reference text
);
create index on public.population_movements (batch_id, date);
create index on public.population_movements (user_id, type);

create table public.weight_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  date date not null default current_date,
  age_days integer,
  sample_count integer not null,
  total_sample_gram numeric(14, 2) not null,
  avg_weight_g numeric(12, 2) not null,
  sd_g numeric(12, 2),
  method text
);
create index on public.weight_records (batch_id, date);

create table public.feed_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  date date not null default current_date,
  item_id uuid references public.inventory_items(id) on delete set null,
  phase text,
  given_qty_kg numeric(14, 2) not null default 0,
  returned_qty_kg numeric(14, 2) not null default 0,
  leftover_qty_kg numeric(14, 2) not null default 0,
  used_qty_kg numeric(14, 2) generated always as
    (given_qty_kg - returned_qty_kg - leftover_qty_kg) stored,
  unit_price numeric(14, 2) not null default 0,
  warehouse text,
  recorder text
);
create index on public.feed_records (batch_id, date);

create table public.egg_productions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  date date not null default current_date,
  total_eggs integer not null default 0,
  good_eggs integer not null default 0,
  cracked_eggs integer not null default 0,
  dirty_eggs integer not null default 0,
  floor_eggs integer not null default 0,
  cull_eggs integer not null default 0,
  total_weight_gram numeric(14, 2),
  live_population integer,
  note text,
  constraint egg_categories_exclusive check (
    total_eggs = good_eggs + cracked_eggs + dirty_eggs + floor_eggs + cull_eggs
  )
);
create index on public.egg_productions (batch_id, date);

create table public.harvests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  date date not null default current_date,
  birds integer not null default 0,
  live_weight_kg numeric(14, 2) not null default 0,
  carcass_kg numeric(14, 2),
  grade text,
  harvest_cost numeric(14, 2) not null default 0,
  product_item_id uuid references public.inventory_items(id) on delete set null,
  note text
);
create index on public.harvests (batch_id, date);

create table public.product_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  product_name text not null,
  harvest_id uuid references public.harvests(id) on delete set null,
  type text not null check (type in ('in', 'out', 'return', 'adjustment')),
  quantity_kg numeric(14, 2) not null default 0,
  unit_price numeric(14, 2) not null default 0,
  partner_id uuid references public.partners(id) on delete set null,
  reference text
);
create index on public.product_inventory_movements (user_id, type);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  buyer_id uuid references public.partners(id) on delete set null,
  batch_id uuid references public.batches(id) on delete set null,
  product text not null,
  quantity numeric(14, 2) not null default 0,
  unit text not null default 'kg',
  unit_price numeric(14, 2) not null default 0,
  gross_amount numeric(14, 2) not null default 0,
  discount numeric(14, 2) not null default 0,
  returns_amount numeric(14, 2) not null default 0,
  deductions numeric(14, 2) not null default 0,
  net_amount numeric(14, 2) not null default 0,
  reversal_of uuid references public.sales(id) on delete set null,
  reference text
);
create index on public.sales (user_id, date);

create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  account text not null,
  direction text not null check (direction in ('debit', 'credit')),
  amount numeric(14, 2) not null default 0,
  description text,
  source_table text,
  source_id uuid
);
create index on public.financial_transactions (user_id, date);

create table public.cost_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  expense_id uuid references public.expenses(id) on delete set null,
  basis text not null,
  period_start date,
  period_end date,
  amount numeric(14, 2) not null default 0,
  note text
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  table_name text not null,
  record_id uuid,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  reason text
);
create index on public.audit_logs (table_name, record_id);

create table public.budget_simulations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  commodity text not null,
  scenario text not null default 'base', -- conservative | base | optimistic
  assumptions jsonb not null default '{}'::jsonb,
  outputs jsonb not null default '{}'::jsonb,
  version text not null default '1.0'
);

-- Extend existing masters with the fields the new logic needs.
alter table public.batches
  add column if not exists strain_id uuid references public.strains(id) on delete set null,
  add column if not exists sex text,
  add column if not exists birds_received integer not null default 0,
  add column if not exists doa_qty integer not null default 0,
  add column if not exists birds_placed integer not null default 0,
  add column if not exists effective_area_m2 numeric(12, 2),
  add column if not exists housing_system text,
  add column if not exists target_age_days integer,
  add column if not exists source_doc text,
  add column if not exists closed_at timestamptz;

alter table public.cages
  add column if not exists effective_area_m2 numeric(12, 2),
  add column if not exists housing_system text;

alter table public.vaccination_schedules
  add column if not exists lot text,
  add column if not exists expiry_date date,
  add column if not exists route text,
  add column if not exists dose text,
  add column if not exists administered_by text,
  add column if not exists withdrawal_days integer;

alter table public.expenses
  add column if not exists batch_id uuid references public.batches(id) on delete set null,
  add column if not exists allocation_basis text,
  add column if not exists payment_status text not null default 'paid';

-- Reject impossible population movements before they are written.
create or replace function public.validate_population_movement()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  available numeric(12, 2);
begin
  perform set_config('app.user_id', new.user_id::text, true);
  if new.type = 'adjustment' and not new.approved then
    raise exception 'Penyesuaian populasi memerlukan persetujuan';
  end if;
  if new.type <> 'adjustment' and new.quantity <= 0 then
    raise exception 'Jumlah mutasi harus lebih dari nol';
  end if;
  if new.type in ('mortality', 'culling', 'live_sale', 'harvest', 'transfer_out') then
    select current_population into available from public.batches where id = new.batch_id;
    if available is null or new.quantity > available then
      raise exception 'Jumlah % melebihi populasi tersedia (%)', new.type, available;
    end if;
  end if;
  if new.type = 'adjustment' then
    select current_population into available from public.batches where id = new.batch_id;
    if coalesce(available, 0) + new.quantity < 0 then
      raise exception 'Populasi tidak boleh negatif';
    end if;
  end if;
  return new;
end;
$$;

create trigger population_movement_validate
before insert or update on public.population_movements
for each row execute function public.validate_population_movement();

-- current_population is derived from the ledger; nobody edits it directly.
create or replace function public.refresh_batch_population()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ids uuid[];
  bid uuid;
  new_population numeric(12, 2);
begin
  if tg_op = 'DELETE' then
    ids := array[old.batch_id];
  elsif tg_op = 'UPDATE' and old.batch_id <> new.batch_id then
    ids := array[old.batch_id, new.batch_id];
  else
    ids := array[new.batch_id];
  end if;

  perform set_config('app.user_id', coalesce(new.user_id, old.user_id)::text, true);

  foreach bid in array ids loop
    select coalesce(sum(
      case
        when type in ('placement', 'transfer_in') then quantity
        when type = 'adjustment' then quantity
        else -quantity
      end
    ), 0)
    into new_population
    from public.population_movements
    where batch_id = bid;

    update public.batches
       set current_population = greatest(0, new_population)::integer
     where id = bid;
  end loop;

  return coalesce(new, old);
end;
$$;

create trigger population_movement_refresh
after insert or update or delete on public.population_movements
for each row execute function public.refresh_batch_population();

-- Feed usage is the single source for feed stock outflow. The existing
-- goods_movements trigger then updates inventory and stock_history once.
create or replace function public.feed_record_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.user_id', new.user_id::text, true);
  if new.used_qty_kg > 0 and new.item_id is not null then
    insert into public.goods_movements (user_id, date, item_id, type, quantity, notes)
    values (new.user_id, new.date, new.item_id, 'out', new.used_qty_kg, 'feed_record:' || new.id::text);
  end if;
  return new;
end;
$$;

create trigger feed_record_stock
after insert on public.feed_records
for each row execute function public.feed_record_stock();

-- Audit trail for every change to business-critical data.
create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
begin
  actor := nullif(current_setting('app.user_id', true), '')::uuid;
  insert into public.audit_logs (user_id, table_name, record_id, action, before_data, after_data, reason)
  values (
    coalesce(actor, (case when tg_op = 'DELETE' then old.user_id else new.user_id end)),
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    tg_op,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end,
    nullif(current_setting('app.reason', true), '')
  );
  return coalesce(new, old);
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'batches', 'population_movements', 'feed_records', 'weight_records',
    'egg_productions', 'harvests', 'product_inventory_movements', 'sales',
    'expenses', 'inventory_items', 'goods_movements'
  ]
  loop
    execute format(
      'create trigger audit_%I after insert or update or delete on public.%I ' ||
      'for each row execute function public.write_audit_log()',
      t, t
    );
  end loop;
end $$;

-- Apply the same tenant policy to the new tables.
do $$
declare
  t text;
begin
  foreach t in array array[
    'strains', 'benchmark_profiles', 'population_movements', 'weight_records',
    'feed_records', 'egg_productions', 'harvests', 'product_inventory_movements',
    'sales', 'financial_transactions', 'cost_allocations', 'audit_logs',
    'budget_simulations'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format(
      'create policy "owner_access" on public.%I for all ' ||
      'using (user_id = public.current_app_user()) ' ||
      'with check (user_id = public.current_app_user())',
      t
    );
    execute format('create index on public.%I (user_id)', t);
  end loop;
end $$;
