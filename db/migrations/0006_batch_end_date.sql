-- Batches can be closed with a harvest end date.
-- When status = 'harvested', batches.end_date is filled and age is measured
-- from start_date to end_date instead of up to today.

alter table public.batches
  add column if not exists end_date date;

-- Backfill closed batches from the latest harvest date they already have.
update public.batches b
   set end_date = greatest(
         coalesce(b.start_date, current_date),
         h.last_date
       )
  from (
    select batch_id, max(date) as last_date
      from public.harvests
     group by batch_id
  ) h
 where h.batch_id = b.id
   and b.status = 'harvested'
   and b.end_date is null;

-- If a closed batch also stored closed_at, use it when there was no harvest.
update public.batches
   set end_date = greatest(coalesce(start_date, current_date), closed_at::date)
 where status = 'harvested'
   and end_date is null
   and closed_at is not null;

-- Keep end_date consistent no matter which client writes the row.
create or replace function public.batch_end_date_sync()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'harvested' then
    if new.end_date is null then
      new.end_date := greatest(coalesce(new.start_date, current_date), current_date);
    end if;
  else
    new.end_date := null;
  end if;

  return new;
end;
$$;

drop trigger if exists batch_end_date_sync on public.batches;
create trigger batch_end_date_sync
before insert or update on public.batches
for each row execute function public.batch_end_date_sync();

comment on column public.batches.end_date is
  'Harvest end date. Set when status = harvested; age is start_date to end_date.';
