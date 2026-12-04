-- MAJUJAYAFARM: link medicine/vaccine/vitamin inventory to livestock health.
--
-- medicine_admin: medication given -> goods_movement out when item+quantity set.
-- vaccination_schedules: vaccination done -> goods_movement out when item+quantity set.
-- Pending vaccination schedules do not deduct stock.

alter table public.medicine_admin
  add column if not exists item_id uuid references public.inventory_items(id) on delete set null,
  add column if not exists quantity numeric(14, 2) not null default 0,
  add column if not exists goods_movement_id uuid;

alter table public.vaccination_schedules
  add column if not exists item_id uuid references public.inventory_items(id) on delete set null,
  add column if not exists quantity numeric(14, 2) not null default 0,
  add column if not exists goods_movement_id uuid;

create index if not exists medicine_admin_item_idx on public.medicine_admin (item_id);
create index if not exists vaccination_schedules_item_idx on public.vaccination_schedules (item_id);

create or replace function public.sync_health_inventory_movement(p_table text, p_row_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_item uuid;
  v_qty numeric(14, 2);
  v_date date;
  v_user uuid;
  v_should boolean;
  v_movement uuid;
  v_note text;
  v_old_item uuid;
  v_old_qty numeric(14, 2);
begin
  if p_table = 'medicine_admin' then
    select id, user_id, date, batch_id, item_id, quantity, goods_movement_id, medicine_name, null::text as status
      into r
      from public.medicine_admin where id = p_row_id;
  elsif p_table = 'vaccination_schedules' then
    select id, user_id, scheduled_date as date, batch_id, item_id, quantity, goods_movement_id, vaccine_name as medicine_name, status
      into r
      from public.vaccination_schedules where id = p_row_id;
  else
    return;
  end if;

  if r.id is null then
    return;
  end if;

  v_user := r.user_id;
  v_item := r.item_id;
  v_qty := greatest(coalesce(r.quantity, 0), 0);
  v_date := coalesce(r.date, current_date);
  v_movement := r.goods_movement_id;
  v_note := p_table || ':' || p_row_id::text;

  perform set_config('app.user_id', v_user::text, true);

  v_should := v_item is not null and v_qty > 0;
  if p_table = 'vaccination_schedules' then
    v_should := v_should and r.status = 'done';
  end if;

  if not v_should then
    if v_movement is not null then
      select item_id, quantity into v_old_item, v_old_qty
        from public.goods_movements where id = v_movement;
      if v_old_item is not null then
        update public.inventory_items
           set quantity = quantity + coalesce(v_old_qty, 0)
         where id = v_old_item;
      end if;
      delete from public.stock_history where reference = v_movement::text;
      delete from public.goods_movements where id = v_movement;
    end if;

    if p_table = 'medicine_admin' then
      update public.medicine_admin set goods_movement_id = null where id = p_row_id and goods_movement_id is not null;
    else
      update public.vaccination_schedules set goods_movement_id = null where id = p_row_id and goods_movement_id is not null;
    end if;
    return;
  end if;

  if v_movement is not null then
    select item_id, quantity into v_old_item, v_old_qty
      from public.goods_movements where id = v_movement;

    if v_old_item is not null and (v_old_item is distinct from v_item or v_old_qty is distinct from v_qty) then
      -- Reverse old stock effect.
      update public.inventory_items
         set quantity = quantity + coalesce(v_old_qty, 0)
       where id = v_old_item;
      -- Apply new stock effect.
      update public.inventory_items
         set quantity = quantity - v_qty
       where id = v_item;
    elsif v_old_item is null then
      update public.inventory_items
         set quantity = quantity - v_qty
       where id = v_item;
    end if;

    update public.goods_movements
       set date = v_date, item_id = v_item, type = 'out', quantity = v_qty, notes = v_note
     where id = v_movement;

    delete from public.stock_history where reference = v_movement::text;
    insert into public.stock_history (user_id, item_id, date, change_qty, balance, reference)
    select v_user, v_item, v_date, -v_qty, i.quantity, v_movement::text
      from public.inventory_items i where i.id = v_item;
  else
    insert into public.goods_movements (user_id, date, item_id, type, quantity, notes)
    values (v_user, v_date, v_item, 'out', v_qty, v_note)
    returning id into v_movement;

    if p_table = 'medicine_admin' then
      update public.medicine_admin set goods_movement_id = v_movement where id = p_row_id;
    else
      update public.vaccination_schedules set goods_movement_id = v_movement where id = p_row_id;
    end if;
  end if;
end;
$$;

create or replace function public.medicine_admin_inventory_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform set_config('app.user_id', old.user_id::text, true);
    if old.goods_movement_id is not null then
      update public.inventory_items i
         set quantity = i.quantity + gm.quantity
        from public.goods_movements gm
       where gm.id = old.goods_movement_id and i.id = gm.item_id;
      delete from public.stock_history where reference = old.goods_movement_id::text;
      delete from public.goods_movements where id = old.goods_movement_id;
    end if;
    return old;
  end if;
  perform public.sync_health_inventory_movement('medicine_admin', new.id);
  return new;
end;
$$;

drop trigger if exists medicine_admin_inventory_sync on public.medicine_admin;
create trigger medicine_admin_inventory_sync
after insert or update of date, item_id, quantity, medicine_name, batch_id
on public.medicine_admin
for each row execute function public.medicine_admin_inventory_trigger();

drop trigger if exists medicine_admin_inventory_delete on public.medicine_admin;
create trigger medicine_admin_inventory_delete
after delete on public.medicine_admin
for each row execute function public.medicine_admin_inventory_trigger();

create or replace function public.vaccination_schedule_inventory_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform set_config('app.user_id', old.user_id::text, true);
    if old.goods_movement_id is not null then
      update public.inventory_items i
         set quantity = i.quantity + gm.quantity
        from public.goods_movements gm
       where gm.id = old.goods_movement_id and i.id = gm.item_id;
      delete from public.stock_history where reference = old.goods_movement_id::text;
      delete from public.goods_movements where id = old.goods_movement_id;
    end if;
    return old;
  end if;
  perform public.sync_health_inventory_movement('vaccination_schedules', new.id);
  return new;
end;
$$;

drop trigger if exists vaccination_schedule_inventory_sync on public.vaccination_schedules;
create trigger vaccination_schedule_inventory_sync
after insert or update of scheduled_date, item_id, quantity, status, vaccine_name, batch_id
on public.vaccination_schedules
for each row execute function public.vaccination_schedule_inventory_trigger();

drop trigger if exists vaccination_schedule_inventory_delete on public.vaccination_schedules;
create trigger vaccination_schedule_inventory_delete
after delete on public.vaccination_schedules
for each row execute function public.vaccination_schedule_inventory_trigger();
