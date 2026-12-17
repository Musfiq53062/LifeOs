create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Configure exactly one verified owner from the SQL console, never from user metadata.
create table private.owner_email (
  singleton boolean primary key default true check (singleton),
  email text not null
);
revoke all on private.owner_email from public,anon,authenticated;

create table public.access_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  verified boolean not null,
  is_admin boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','denied','revoked')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  check (not is_admin or (verified and status='approved'))
);
create unique index one_admin on public.access_requests(is_admin) where is_admin;
alter table public.access_requests enable row level security;
revoke all on public.access_requests from public,anon,authenticated;
grant select(user_id,email,verified,is_admin,status,requested_at,decided_at),
      update(status) on public.access_requests to authenticated;

create function private.sync_request() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  owner_match boolean;
  confirmed boolean := new.email_confirmed_at is not null;
begin
  owner_match := confirmed and exists (
    select 1 from private.owner_email where lower(email)=lower(new.email)
  );
  insert into public.access_requests(user_id,email,verified,is_admin,status)
  values(new.id,coalesce(new.email,''),confirmed,owner_match,
         case when owner_match then 'approved' else 'pending' end)
  on conflict(user_id) do update set
    email=excluded.email, verified=excluded.verified, is_admin=excluded.is_admin,
    status=case when owner_match then 'approved'
                when public.access_requests.is_admin or public.access_requests.email<>excluded.email then 'pending'
                else public.access_requests.status end;
  return new;
end;
$$;
revoke execute on function private.sync_request() from public,anon,authenticated;
create trigger track_registration after insert or update of email,email_confirmed_at
on auth.users for each row execute function private.sync_request();
insert into public.access_requests(user_id,email,verified)
select id,coalesce(email,''),email_confirmed_at is not null from auth.users
on conflict do nothing;

create function private.is_owner() returns boolean language sql stable
security definer set search_path='' as $$
  select exists(select from public.access_requests
    where user_id=auth.uid() and verified and is_admin and status='approved')
$$;
revoke execute on function private.is_owner() from public,anon;
grant execute on function private.is_owner() to authenticated;

create policy read_access on public.access_requests for select to authenticated
using (user_id=(select auth.uid()) or (select private.is_owner()));
create policy manage_access on public.access_requests for update to authenticated
using (not is_admin and (select private.is_owner()))
with check (not is_admin and (select private.is_owner()) and
 (status in ('denied','revoked') or (status='approved' and verified)));

create function private.record_decision() returns trigger language plpgsql
set search_path='' as $$
begin
  new.decided_at=now();
  new.decided_by=auth.uid();
  return new;
end;
$$;
revoke execute on function private.record_decision() from public,anon,authenticated;
create trigger stamp_decision before update of status on public.access_requests
for each row when (old.status is distinct from new.status)
execute function private.record_decision();

-- Restrictive policies are combined with the owner check in 001.
create policy require_approval on public.items as restrictive for all to authenticated
using (exists(select 1 from public.access_requests a
  where a.user_id=(select auth.uid()) and a.verified and a.status='approved'))
with check (exists(select 1 from public.access_requests a
  where a.user_id=(select auth.uid()) and a.verified and a.status='approved'));
