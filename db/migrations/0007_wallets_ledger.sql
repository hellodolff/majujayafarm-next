-- MAJUJAYAFARM: wallets + a single cash ledger.
--
-- Every incoming and outgoing rupiah is written to financial_transactions,
-- which now becomes the wallet ledger. Existing finance tables keep working:
-- triggers mirror incomes, expenses, sales, harvest sales, batch costs and
-- harvest costs into the ledger.
--
-- The migration is idempotent: it is safe to run again.

-- ---------------------------------------------------------------------------
-- 1. Wallets.
-- ---------------------------------------------------------------------------

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  type text not null default 'cash' check (type in ('cash', 'bank', 'ewallet')),
  opening_balance numeric(16, 2) not null default 0,
  is_active boolean not null default true,
  sort integer not null default 0
);
create index if not exists wallets_user_idx on public.wallets (user_id);
create unique index if not exists wallets_user_name_idx on public.wallets (user_id, name);

-- ---------------------------------------------------------------------------
-- 2. financial_transactions becomes the wallet ledger.
-- ---------------------------------------------------------------------------

alter table public.financial_transactions
  add column if not exists wallet_id uuid references public.wallets(id) on delete set null,
  add column if not exists category text,
  add column if not exists transfer_group_id uuid;

alter table public.financial_transactions
  drop constraint if exists financial_transactions_direction_check;

-- Old rows used debit/credit; the ledger speaks in/out.
update public.financial_transactions
   set direction = case
         when direction = 'debit' then 'in'
         when direction = 'credit' then 'out'
         else direction
       end
 where direction in ('debit', 'credit');

alter table public.financial_transactions
  add constraint financial_transactions_direction_check check (direction in ('in', 'out'));

alter table public.financial_transactions
  alter column direction set default 'in';

-- One ledger row per source row and category. Manual ledger entries have no
-- source and are intentionally outside this index.
create unique index if not exists financial_transactions_source_idx
  on public.financial_transactions (source_table, source_id, category)
  where source_table is not null and source_id is not null;

create index if not exists financial_transactions_wallet_idx
  on public.financial_transactions (user_id, wallet_id, date);

-- The wallet can be chosen on manual income/expense entries. When empty the
-- default wallet is used.
alter table public.incomes
  add column if not exists wallet_id uuid references public.wallets(id) on delete set null;
alter table public.expenses
  add column if not exists wallet_id uuid references public.wallets(id) on delete set null,
  add column if not exists source_table text,
  add column if not exists source_id uuid;

-- One expense row per source document (for example a feed purchase).
create unique index if not exists expenses_source_idx
  on public.expenses (source_table, source_id)
  where source_id is not null;

-- ---------------------------------------------------------------------------
-- 3. Default wallet helper.
-- ---------------------------------------------------------------------------

create or replace function public.default_wallet_id(p_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  perform set_config('app.user_id', p_user::text, true);

  select id
    into v_id
    from public.wallets
   where user_id = p_user
     and is_active
   order by sort, created_at
   limit 1;

  if v_id is null then
    insert into public.wallets (user_id, name, type, opening_balance, sort)
    values (p_user, 'Kas Utama', 'cash', 0, 0)
    on conflict (user_id, name) do update set is_active = true
    returning id into v_id;
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Ledger writer.
-- ---------------------------------------------------------------------------

create or replace function public.write_ledger(
  p_user uuid,
  p_date date,
  p_wallet uuid,
  p_direction text,
  p_amount numeric,
  p_category text,
  p_description text,
  p_source_table text,
  p_source_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet uuid;
begin
  perform set_config('app.user_id', p_user::text, true);

  if p_amount is null or round(p_amount, 2) = 0 then
    delete from public.financial_transactions
     where source_table = p_source_table
       and source_id = p_source_id
       and category = p_category;
    return;
  end if;

  v_wallet := coalesce(p_wallet, public.default_wallet_id(p_user));

  insert into public.financial_transactions (
    user_id, date, account, direction, amount, description,
    source_table, source_id, category, wallet_id
  ) values (
    p_user, coalesce(p_date, current_date), 'wallet', p_direction,
    round(p_amount, 2), p_description, p_source_table, p_source_id,
    p_category, v_wallet
  )
  on conflict (source_table, source_id, category)
    where source_table is not null and source_id is not null
  do update set
    date = excluded.date,
    direction = excluded.direction,
    amount = excluded.amount,
    description = excluded.description,
    wallet_id = excluded.wallet_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Mirror the existing finance tables into the ledger.
-- ---------------------------------------------------------------------------

create or replace function public.sync_source_ledger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_id uuid;
  v_date date;
  v_wallet uuid;
  v_amount numeric;
  v_direction text;
  v_category text;
  v_description text;
  v_source text;
begin
  v_source := tg_table_name;

  if tg_op = 'DELETE' then
    perform set_config('app.user_id', old.user_id::text, true);
    delete from public.financial_transactions
     where source_table = v_source
       and source_id = old.id;
    return old;
  end if;

  v_user := new.user_id;
  v_id := new.id;
  perform set_config('app.user_id', v_user::text, true);

  if v_source = 'incomes' then
    v_date := new.date;
    v_wallet := new.wallet_id;
    v_amount := new.amount;
    v_direction := 'in';
    v_category := 'income';
    v_description := new.description;
  elsif v_source = 'expenses' then
    -- Feed purchases own their cash movement through feed_payments, so the
    -- automatically created expense is accrual-only.
    if new.source_table = 'feed_purchases' then
      delete from public.financial_transactions
       where source_table = v_source and source_id = new.id;
      return new;
    end if;
    v_date := new.date;
    v_wallet := new.wallet_id;
    v_amount := new.amount;
    v_direction := 'out';
    v_category := 'expense';
    v_description := new.description;
  elsif v_source = 'sales' then
    v_date := new.date;
    v_wallet := null;
    v_amount := new.net_amount;
    v_direction := 'in';
    v_category := 'sales';
    v_description := new.product;
  elsif v_source = 'harvest_sales' then
    v_date := new.date;
    v_wallet := null;
    v_amount := coalesce(new.quantity, 0) * coalesce(new.price_per_kg, 0);
    v_direction := 'in';
    v_category := 'harvest_sale';
    v_description := 'Penjualan panen';
  elsif v_source = 'batch_costs' then
    v_date := new.date;
    v_wallet := null;
    v_amount := new.amount;
    v_direction := 'out';
    v_category := 'batch_cost';
    v_description := new.description;
  elsif v_source = 'harvests' then
    v_date := new.date;
    v_wallet := null;
    v_amount := coalesce(new.harvest_cost, 0) + coalesce(new.biaya_angkut, 0);
    v_direction := 'out';
    v_category := 'harvest_cost';
    v_description := 'Biaya panen dan angkut';
  else
    return new;
  end if;

  perform public.write_ledger(
    v_user, v_date, v_wallet, v_direction, v_amount,
    v_category, v_description, v_source, v_id
  );

  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'incomes', 'expenses', 'sales', 'harvest_sales', 'batch_costs', 'harvests'
  ]
  loop
    execute format('drop trigger if exists ledger_%I on public.%I', t, t);
    execute format(
      'create trigger ledger_%I after insert or update or delete on public.%I ' ||
      'for each row execute function public.sync_source_ledger()',
      t, t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Backfill the ledger from data that existed before this migration.
-- ---------------------------------------------------------------------------

insert into public.financial_transactions (
  user_id, date, account, direction, amount, description,
  source_table, source_id, category, wallet_id
)
select i.user_id, i.date, 'wallet', 'in', i.amount, i.description,
       'incomes', i.id, 'income', public.default_wallet_id(i.user_id)
  from public.incomes i
 where i.amount <> 0
on conflict (source_table, source_id, category)
  where source_table is not null and source_id is not null
do nothing;

insert into public.financial_transactions (
  user_id, date, account, direction, amount, description,
  source_table, source_id, category, wallet_id
)
select e.user_id, e.date, 'wallet', 'out', e.amount, e.description,
       'expenses', e.id, 'expense', public.default_wallet_id(e.user_id)
  from public.expenses e
 where e.amount <> 0
   and coalesce(e.source_table, '') <> 'feed_purchases'
on conflict (source_table, source_id, category)
  where source_table is not null and source_id is not null
do nothing;

insert into public.financial_transactions (
  user_id, date, account, direction, amount, description,
  source_table, source_id, category, wallet_id
)
select s.user_id, s.date, 'wallet', 'in', s.net_amount, s.product,
       'sales', s.id, 'sales', public.default_wallet_id(s.user_id)
  from public.sales s
 where coalesce(s.net_amount, 0) <> 0
on conflict (source_table, source_id, category)
  where source_table is not null and source_id is not null
do nothing;

insert into public.financial_transactions (
  user_id, date, account, direction, amount, description,
  source_table, source_id, category, wallet_id
)
select h.user_id, h.date, 'wallet', 'in',
       coalesce(h.quantity, 0) * coalesce(h.price_per_kg, 0),
       'Penjualan panen', 'harvest_sales', h.id, 'harvest_sale',
       public.default_wallet_id(h.user_id)
  from public.harvest_sales h
 where coalesce(h.quantity, 0) * coalesce(h.price_per_kg, 0) <> 0
on conflict (source_table, source_id, category)
  where source_table is not null and source_id is not null
do nothing;

insert into public.financial_transactions (
  user_id, date, account, direction, amount, description,
  source_table, source_id, category, wallet_id
)
select c.user_id, c.date, 'wallet', 'out', c.amount, c.description,
       'batch_costs', c.id, 'batch_cost', public.default_wallet_id(c.user_id)
  from public.batch_costs c
 where c.amount <> 0
on conflict (source_table, source_id, category)
  where source_table is not null and source_id is not null
do nothing;

insert into public.financial_transactions (
  user_id, date, account, direction, amount, description,
  source_table, source_id, category, wallet_id
)
select h.user_id, h.date, 'wallet', 'out',
       coalesce(h.harvest_cost, 0) + coalesce(h.biaya_angkut, 0),
       'Biaya panen dan angkut', 'harvests', h.id, 'harvest_cost',
       public.default_wallet_id(h.user_id)
  from public.harvests h
 where coalesce(h.harvest_cost, 0) + coalesce(h.biaya_angkut, 0) <> 0
on conflict (source_table, source_id, category)
  where source_table is not null and source_id is not null
do nothing;

-- Manual ledger rows always land in a wallet.
create or replace function public.financial_transaction_default_wallet()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.user_id', new.user_id::text, true);

  if new.wallet_id is null then
    new.wallet_id := public.default_wallet_id(new.user_id);
  end if;
  if new.category is null or new.category = '' then
    new.category := 'manual';
  end if;
  if new.account is null or new.account = '' then
    new.account := 'wallet';
  end if;

  return new;
end;
$$;

drop trigger if exists financial_transaction_default_wallet on public.financial_transactions;
create trigger financial_transaction_default_wallet
before insert or update on public.financial_transactions
for each row execute function public.financial_transaction_default_wallet();

update public.financial_transactions
   set wallet_id = public.default_wallet_id(user_id)
 where wallet_id is null;

-- ---------------------------------------------------------------------------
-- 7. Tenant isolation + audit for wallets.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['wallets']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists "owner_access" on public.%I', t);
    execute format(
      'create policy "owner_access" on public.%I for all ' ||
      'using (user_id = public.current_app_user()) ' ||
      'with check (user_id = public.current_app_user())',
      t
    );
  end loop;
end $$;

drop trigger if exists audit_wallets on public.wallets;
create trigger audit_wallets
after insert or update or delete on public.wallets
for each row execute function public.write_audit_log();
