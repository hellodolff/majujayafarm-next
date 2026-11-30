-- MAJUJAYAFARM initial schema for Neon Lakebase Postgres.
-- Run with: npm run db:migrate  (uses DATABASE_URL_UNPOOLED when available)

create extension if not exists pgcrypto;

-- Application-level identity: Neon provides Postgres only, so users and
-- sessions live in ordinary tables. Passwords are scrypt hashes from the API.
create table public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.sessions (user_id);
create index on public.sessions (expires_at);

-- The API sets this GUC inside a transaction before touching tenant data.
create or replace function public.current_app_user()
returns uuid
language sql
stable
set search_path = public
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

create table public.commodities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  code text,
  description text
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  type text not null default 'supplier', -- supplier | buyer | both
  phone text,
  address text
);

create table public.cages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  code text,
  commodity_id uuid references public.commodities(id) on delete set null,
  capacity integer,
  location text
);

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  code text not null,
  commodity_id uuid references public.commodities(id) on delete set null,
  cage_id uuid references public.cages(id) on delete set null,
  initial_population integer not null default 0,
  current_population integer not null default 0,
  start_date date not null default current_date,
  status text not null default 'active',
  supplier_id uuid references public.partners(id) on delete set null
);

create table public.maintenance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  cage_id uuid references public.cages(id) on delete set null,
  date date not null default current_date,
  activity text not null,
  cost numeric(14, 2) not null default 0,
  notes text
);

create table public.daily_inputs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  temperature numeric(6, 2),
  humidity numeric(6, 2),
  mortality integer not null default 0,
  notes text
);

create table public.feed_consumption (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  quantity_kg numeric(12, 2) not null default 0,
  notes text
);

create table public.weighings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  sample_count integer not null default 0,
  average_weight_kg numeric(10, 2) not null default 0,
  notes text
);

create table public.death_losses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  quantity integer not null default 0,
  cause text,
  notes text
);

create table public.harvest_sales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  quantity numeric(12, 2) not null default 0,
  price_per_kg numeric(14, 2) not null default 0,
  buyer_id uuid references public.partners(id) on delete set null,
  notes text
);

create table public.vaccination_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  batch_id uuid references public.batches(id) on delete set null,
  vaccine_name text not null,
  scheduled_date date not null default current_date,
  status text not null default 'pending',
  notes text
);

create table public.medicine_admin (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  medicine_name text not null,
  dosage text,
  purpose text,
  notes text
);

create table public.health_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  condition text not null,
  diagnosis text,
  treatment text,
  notes text
);

create table public.disease_monitoring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  symptoms text,
  suspected_disease text,
  affected_count integer not null default 0,
  status text not null default 'monitoring',
  notes text
);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  category text not null default 'feed',
  unit text not null default 'kg',
  quantity numeric(14, 2) not null default 0,
  min_quantity numeric(14, 2) not null default 0,
  unit_cost numeric(14, 2) not null default 0
);

create table public.goods_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  item_id uuid references public.inventory_items(id) on delete set null,
  type text not null check (type in ('in', 'out')),
  quantity numeric(14, 2) not null default 0,
  partner_id uuid references public.partners(id) on delete set null,
  notes text
);

create table public.stock_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  item_id uuid references public.inventory_items(id) on delete set null,
  date date not null default current_date,
  change_qty numeric(14, 2) not null default 0,
  balance numeric(14, 2) not null default 0,
  reference text
);

create table public.incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  category text not null default 'sales',
  description text,
  amount numeric(14, 2) not null default 0,
  batch_id uuid references public.batches(id) on delete set null,
  partner_id uuid references public.partners(id) on delete set null
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  category text not null default 'feed',
  description text,
  amount numeric(14, 2) not null default 0,
  partner_id uuid references public.partners(id) on delete set null
);

create table public.batch_costs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  batch_id uuid references public.batches(id) on delete set null,
  category text not null default 'feed',
  description text,
  amount numeric(14, 2) not null default 0
);

-- Keep stock in sync. The GUC is set again here so the definer function
-- still passes the FORCE RLS policies of the two tables it writes.
create or replace function public.apply_goods_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delta numeric(14, 2);
  v_balance numeric(14, 2);
begin
  perform set_config('app.user_id', new.user_id::text, true);
  v_delta := case when new.type = 'in' then new.quantity else -new.quantity end;

  update public.inventory_items
     set quantity = quantity + v_delta
   where id = new.item_id and user_id = new.user_id
   returning quantity into v_balance;

  insert into public.stock_history (user_id, item_id, date, change_qty, balance, reference)
  values (new.user_id, new.item_id, new.date, v_delta, v_balance, new.id::text);
  return new;
end;
$$;

create trigger goods_movement_stock
after insert on public.goods_movements
for each row execute function public.apply_goods_movement();

-- Tenant isolation at the database level. FORCE makes it apply to the app
-- role even though it owns the tables.
do $$
declare
  t text;
begin
  for t in
    select unnest(array[
      'commodities', 'partners', 'cages', 'batches', 'maintenance',
      'daily_inputs', 'feed_consumption', 'weighings', 'death_losses',
      'harvest_sales', 'vaccination_schedules', 'medicine_admin',
      'health_history', 'disease_monitoring', 'inventory_items',
      'goods_movements', 'stock_history', 'incomes', 'expenses', 'batch_costs'
    ])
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

create index on public.batches (user_id, status);
create index on public.daily_inputs (user_id, date);
create index on public.feed_consumption (user_id, date);
create index on public.incomes (user_id, date);
create index on public.expenses (user_id, date);
create index on public.goods_movements (user_id, date);
