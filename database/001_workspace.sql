create table public.items (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null,
  kind text not null,
  data jsonb not null,
  revision int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id,id),
  check (kind in ('Preferences','Task','Event','Project','Note','Document','Course','Assessment','Paper','Experiment','Dataset','Application','ProfileItem','Account','Budget','SavingsGoal','Transaction','Subscription')),
  check (jsonb_typeof(data)='object' and data ?& array['title','type','id']
    and (data->>'type'=kind and data->>'id'=id::text
    and length(trim(data->>'title')) between 1 and 500) is true
    and octet_length(data::text) <= 12000000)
);
create unique index single_profile on public.items(owner_id) where kind='Preferences';
create index item_lookup on public.items(owner_id,kind,updated_at desc);
alter table public.items enable row level security;
revoke all on public.items from public,anon,authenticated;
grant select,delete on public.items to authenticated;
grant insert(id,kind,data),update(data) on public.items to authenticated;
create policy own_records on public.items for all to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

create function public.bump_revision() returns trigger language plpgsql
set search_path = '' as $$
begin
  new.updated_at = now();
  new.revision = old.revision+1;
  return new;
end;
$$;
revoke execute on function public.bump_revision() from public,anon,authenticated;
create trigger timestamp_item before update on public.items
for each row execute function public.bump_revision();
