-- MAJUJAYAFARM: feed purchasing with cash / tempo payment terms.
--
-- One purchase document produces exactly:
--   * one stock-in movement (goods_movements)       -> inventory quantity up
--   * one accrual expense (expenses, category feed) -> cost recognised at receipt
--   * one or more cash payments (feed_payments)     -> wallet ledger out
--
-- Cash purchases create their single payment automatically on the receipt date.
-- Tempo purchases create a payable that can be paid in instalments until the
-- due date. The due date is always date + tempo_days.
--
-- The migration is idempotent: it is safe to run again.

-- ---------------------------------------------------------------------------
-- 1. Tables.
-- ---------------------------------------------------------------------------

create table if not exists public.feed_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  supplier_id uuid references public.partners(id) on delete set null,
  item_id uuid references public.inventory_items(id) on delete set null,
  invoice_no text,
  quantity numeric(14, 2) not null default 0,
  unit text not null default 'kg',
  unit_price numeric(14, 2) not null default 0,
  total numeric(16, 2) generated always as (round(quantity * unit_price, 2)) stored,
  payment_term text not null default 'cash' check (payment_term in ('cash', 'tempo')),
  tempo_days integer not null default 0,
  due_date date,
  paid_amount numeric(16, 2) not null default 0,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'partial', 'paid')),
  wallet_id uuid references public.wallets(id) on delete set null,
  notes text,
  goods_movement_id uuid,
  expense_id uuid
);
create index if not exists feed_purchases_user_date_idx
  on public.feed_purchases (user_id, date);
create index if not exists feed_purchases_user_due_idx
  on public.feed_purchases (user_id, due_date);
create index if not exists feed_purchases_item_idx
  on public.feed_purchases (item_id);

create table if not exists public.feed_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  purchase_id uuid not null references public.feed_purchases(id) on delete cascade,
  date date not null default current_date,
  amount numeric(16, 2) not null default 0,
  wallet_id uuid references public.wallets(id) on delete set null,
  notes text,
  is_auto boolean not null default false
);
create index if not exists feed_payments_purchase_idx
  on public.feed_payments (purchase_id);
create index if not exists feed_payments_user_date_idx
  on public.feed_payments (user_id, date);

-- ---------------------------------------------------------------------------
-- 2. Normalise a purchase before it is written.
-- ---------------------------------------------------------------------------

create or replace function public.feed_purchase_before()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total numeric(16, 2);
begin
  perform set_config('app.user_id', new.user_id::text, true);

  new.quantity := greatest(coalesce(new.quantity, 0), 0);
  new.unit_price := greatest(coalesce(new.unit_price, 0), 0);
  new.unit := coalesce(nullif(trim(new.unit), ''), 'kg');
  v_total := round(new.quantity * new.unit_price, 2);

  if new.payment_term not in ('cash', 'tempo') then
    new.payment_term := 'cash';
  end if;

  if new.payment_term = 'cash' then
    new.tempo_days := 0;
    new.due_date := coalesce(new.date, current_date);
  else
    new.tempo_days := greatest(coalesce(new.tempo_days, 0), 0);
    new.due_date := coalesce(new.date, current_date) + new.tempo_days;
  end if;

  if coalesce(new.paid_amount, 0) > v_total + 0.01 then
    raise exception 'Pembayaran melebihi total pembelian pakan';
  end if;

  return new;
end;
$$;

drop trigger if exists feed_purchase_before on public.feed_purchases;
create trigger feed_purchase_before
before insert or update on public.feed_purchases
for each row execute function public.feed_purchase_before();

-- Weighted average purchase price keeps the stock value meaningful.
create or replace function public.refresh_feed_item_cost(p_item uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_item is null then
    return;
  end if;

  update public.inventory_items i
     set unit_cost = coalesce((
       select round(sum(p.quantity * p.unit_price) / nullif(sum(p.quantity), 0), 2)
         from public.feed_purchases p
        where p.item_id = i.id
     ), i.unit_cost)
   where i.id = p_item;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Keep the payment status in sync with the payment rows.
-- ---------------------------------------------------------------------------

create or replace function public.refresh_feed_purchase_payment(p_purchase uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_total numeric(16, 2);
  v_paid numeric(16, 2);
  v_status text;
begin
  select user_id, round(quantity * unit_price, 2)
    into v_user, v_total
    from public.feed_purchases
   where id = p_purchase;

  if v_user is null then
    return;
  end if;

  perform set_config('app.user_id', v_user::text, true);

  select coalesce(sum(amount), 0)
    into v_paid
    from public.feed_payments
   where purchase_id = p_purchase;

  v_paid := round(v_paid, 2);
  v_status := case
    when v_paid >= v_total - 0.01 then 'paid'
    when v_paid > 0 then 'partial'
    else 'unpaid'
  end;

  update public.feed_purchases
     set paid_amount = v_paid,
         payment_status = v_status
   where id = p_purchase;

  update public.expenses
     set payment_status = v_status
   where source_table = 'feed_purchases'
     and source_id = p_purchase;
end;
$$;

create or replace function public.feed_payment_before()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total numeric(16, 2);
  v_other numeric(16, 2);
  v_wallet uuid;
begin
  perform set_config('app.user_id', new.user_id::text, true);

  select round(quantity * unit_price, 2), wallet_id
    into v_total, v_wallet
    from public.feed_purchases
   where id = new.purchase_id;

  if v_total is null then
    raise exception 'Pembelian pakan tidak ditemukan';
  end if;

  if coalesce(new.amount, 0) <= 0 then
    raise exception 'Jumlah pembayaran harus lebih dari nol';
  end if;

  select coalesce(sum(amount), 0)
    into v_other
    from public.feed_payments
   where purchase_id = new.purchase_id
     and id <> new.id;

  if v_other + new.amount > v_total + 0.01 then
    raise exception 'Jumlah pembayaran melebihi sisa utang';
  end if;

  if new.wallet_id is null then
    new.wallet_id := v_wallet;
  end if;

  return new;
end;
$$;

drop trigger if exists feed_payment_before on public.feed_payments;
create trigger feed_payment_before
before insert or update on public.feed_payments
for each row execute function public.feed_payment_before();

create or replace function public.feed_payment_after()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase uuid;
  v_user uuid;
begin
  v_purchase := case when tg_op = 'DELETE' then old.purchase_id else new.purchase_id end;
  v_user := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  perform set_config('app.user_id', v_user::text, true);

  if tg_op = 'DELETE' then
    delete from public.financial_transactions
     where source_table = 'feed_payments'
       and source_id = old.id;
  else
    perform public.write_ledger(
      new.user_id, new.date, new.wallet_id, 'out', new.amount,
      'feed_payment', 'Pembayaran pembelian pakan', 'feed_payments', new.id
    );
  end if;

  if tg_op <> 'DELETE' then
    perform public.refresh_feed_purchase_payment(v_purchase);
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists feed_payment_after on public.feed_payments;
create trigger feed_payment_after
after insert or update or delete on public.feed_payments
for each row execute function public.feed_payment_after();

-- ---------------------------------------------------------------------------
-- 4. Create the derived stock movement, expense and cash payment.
-- ---------------------------------------------------------------------------

create or replace function public.feed_purchase_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_movement uuid;
  v_expense uuid;
  v_total numeric(16, 2);
  v_item text;
begin
  perform set_config('app.user_id', new.user_id::text, true);
  v_total := round(new.quantity * new.unit_price, 2);

  if new.item_id is not null then
    insert into public.goods_movements (
      user_id, date, item_id, type, quantity, partner_id, notes
    ) values (
      new.user_id, new.date, new.item_id, 'in', new.quantity,
      new.supplier_id, 'feed_purchase:' || new.id::text
    )
    returning id into v_movement;
  end if;

  select name into v_item from public.inventory_items where id = new.item_id;

  insert into public.expenses (
    user_id, date, category, description, amount, partner_id,
    payment_status, source_table, source_id
  ) values (
    new.user_id, new.date, 'feed',
    coalesce(nullif(new.invoice_no, ''),
             'Pembelian pakan ' || coalesce(v_item, '') || ' ' || new.quantity || ' ' || new.unit),
    v_total, new.supplier_id,
    case when new.payment_term = 'cash' then 'paid' else 'unpaid' end,
    'feed_purchases', new.id
  )
  returning id into v_expense;

  update public.feed_purchases
     set goods_movement_id = v_movement,
         expense_id = v_expense
   where id = new.id;

  if new.payment_term = 'cash' and v_total > 0 then
    insert into public.feed_payments (
      user_id, purchase_id, date, amount, wallet_id, notes, is_auto
    ) values (
      new.user_id, new.id, new.date, v_total, new.wallet_id,
      'Pembayaran otomatis (tunai)', true
    );
  end if;

  perform public.refresh_feed_item_cost(new.item_id);

  return new;
end;
$$;

drop trigger if exists feed_purchase_after_insert on public.feed_purchases;
create trigger feed_purchase_after_insert
after insert on public.feed_purchases
for each row execute function public.feed_purchase_after_insert();

create or replace function public.feed_purchase_after_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total numeric(16, 2);
  v_delta numeric(14, 2);
  v_item text;
  v_movement uuid := new.goods_movement_id;
begin
  perform set_config('app.user_id', new.user_id::text, true);
  v_total := round(new.quantity * new.unit_price, 2);

  if v_movement is not null then
    if new.item_id is null then
      -- The item was removed: reverse the original stock-in.
      update public.inventory_items
         set quantity = quantity - old.quantity
       where id = old.item_id;
      delete from public.stock_history
       where reference = v_movement::text;
      delete from public.goods_movements where id = v_movement;
      v_movement := null;
    elsif new.item_id is distinct from old.item_id then
      update public.inventory_items
         set quantity = quantity - old.quantity
       where id = old.item_id;
      update public.inventory_items
         set quantity = quantity + new.quantity
       where id = new.item_id;

      update public.goods_movements
         set date = new.date, item_id = new.item_id, quantity = new.quantity,
             partner_id = new.supplier_id
       where id = v_movement;

      delete from public.stock_history
       where reference = v_movement::text;
      insert into public.stock_history (
        user_id, item_id, date, change_qty, balance, reference
      )
      select new.user_id, new.item_id, new.date, new.quantity, i.quantity,
             v_movement::text
        from public.inventory_items i
       where i.id = new.item_id;
    else
      v_delta := new.quantity - old.quantity;
      if v_delta <> 0 then
        update public.inventory_items
           set quantity = quantity + v_delta
         where id = new.item_id;
        update public.stock_history
           set change_qty = new.quantity,
               balance = balance + v_delta,
               date = new.date
         where reference = v_movement::text;
      else
        update public.stock_history
           set date = new.date
         where reference = v_movement::text;
      end if;

      update public.goods_movements
         set date = new.date, item_id = new.item_id, quantity = new.quantity,
             partner_id = new.supplier_id
       where id = v_movement;
    end if;
  elsif new.item_id is not null then
    -- The item was added later: create the stock-in now.
    insert into public.goods_movements (
      user_id, date, item_id, type, quantity, partner_id, notes
    ) values (
      new.user_id, new.date, new.item_id, 'in', new.quantity,
      new.supplier_id, 'feed_purchase:' || new.id::text
    )
    returning id into v_movement;
  end if;

  if v_movement is distinct from new.goods_movement_id then
    update public.feed_purchases
       set goods_movement_id = v_movement
     where id = new.id;
  end if;

  select name into v_item from public.inventory_items where id = new.item_id;

  if new.expense_id is not null then
    update public.expenses
       set date = new.date,
           amount = v_total,
           partner_id = new.supplier_id,
           description = coalesce(nullif(new.invoice_no, ''),
             'Pembelian pakan ' || coalesce(v_item, '') || ' ' || new.quantity || ' ' || new.unit)
     where id = new.expense_id;
  end if;

  if new.payment_term = 'cash' then
    if v_total <= 0 then
      delete from public.feed_payments
       where purchase_id = new.id and is_auto;
    elsif exists (
      select 1 from public.feed_payments
       where purchase_id = new.id and is_auto
    ) then
      update public.feed_payments
         set date = new.date, amount = v_total,
             wallet_id = coalesce(new.wallet_id, wallet_id)
       where purchase_id = new.id and is_auto;
    else
      insert into public.feed_payments (
        user_id, purchase_id, date, amount, wallet_id, notes, is_auto
      ) values (
        new.user_id, new.id, new.date, v_total, new.wallet_id,
        'Pembayaran otomatis (tunai)', true
      );
    end if;
  else
    delete from public.feed_payments
     where purchase_id = new.id and is_auto;
  end if;

  perform public.refresh_feed_purchase_payment(new.id);

  perform public.refresh_feed_item_cost(old.item_id);
  perform public.refresh_feed_item_cost(new.item_id);

  return new;
end;
$$;

drop trigger if exists feed_purchase_after_update on public.feed_purchases;
create trigger feed_purchase_after_update
after update of date, item_id, quantity, unit_price, supplier_id,
                payment_term, tempo_days, wallet_id, invoice_no, notes
on public.feed_purchases
for each row execute function public.feed_purchase_after_update();

create or replace function public.feed_purchase_after_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.user_id', old.user_id::text, true);

  if old.goods_movement_id is not null then
    update public.inventory_items
       set quantity = quantity - old.quantity
     where id = old.item_id;
    delete from public.stock_history
     where reference = old.goods_movement_id::text;
    delete from public.goods_movements where id = old.goods_movement_id;
  end if;

  if old.expense_id is not null then
    delete from public.expenses where id = old.expense_id;
  end if;

  -- feed_payments cascade and their trigger removes the ledger rows.
  perform public.refresh_feed_item_cost(old.item_id);

  return old;
end;
$$;

drop trigger if exists feed_purchase_after_delete on public.feed_purchases;
create trigger feed_purchase_after_delete
after delete on public.feed_purchases
for each row execute function public.feed_purchase_after_delete();

-- ---------------------------------------------------------------------------
-- 5. Tenant isolation + audit.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['feed_purchases', 'feed_payments']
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

drop trigger if exists audit_feed_purchases on public.feed_purchases;
create trigger audit_feed_purchases
after insert or update or delete on public.feed_purchases
for each row execute function public.write_audit_log();

drop trigger if exists audit_feed_payments on public.feed_payments;
create trigger audit_feed_payments
after insert or update or delete on public.feed_payments
for each row execute function public.write_audit_log();

comment on table public.feed_purchases is
  'Feed purchase document: stock in, accrual expense, and cash/tempo payment.';
comment on column public.feed_purchases.due_date is
  'Always date + tempo_days for tempo purchases, date for cash.';
