-- Harvest note: weight basis, deduction and final selling price.
-- One harvest creates exactly one sale and one product stock movement.

alter table public.harvests
  add column if not exists dasar_bobot text not null default 'live', -- live | carcass
  add column if not exists buyer_id uuid references public.partners(id) on delete set null,
  add column if not exists harga_per_kg numeric(14, 2) not null default 0,
  add column if not exists potongan_bobot_kg numeric(14, 2) not null default 0,
  add column if not exists biaya_angkut numeric(14, 2) not null default 0,
  add column if not exists net_weight_kg numeric(14, 2) generated always as
    (greatest(coalesce(live_weight_kg, 0) - coalesce(potongan_bobot_kg, 0), 0)) stored,
  add column if not exists net_amount numeric(14, 2) generated always as
    (greatest(coalesce(live_weight_kg, 0) - coalesce(potongan_bobot_kg, 0), 0)
      * coalesce(harga_per_kg, 0)) stored;

alter table public.sales
  add column if not exists harvest_id uuid references public.harvests(id) on delete set null;

create or replace function public.harvest_to_sale()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.user_id', new.user_id::text, true);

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
      user_id, product_name, harvest_id, type, quantity_kg, unit_price, partner_id
    )
    values (
      new.user_id,
      case when new.dasar_bobot = 'carcass' then 'Karkas ayam' else 'Ayam hidup' end,
      new.id, 'in', new.net_weight_kg, new.harga_per_kg, new.buyer_id
    );
  end if;

  return new;
end;
$$;

drop trigger if exists harvest_sale on public.harvests;
create trigger harvest_sale
after insert on public.harvests
for each row execute function public.harvest_to_sale();
