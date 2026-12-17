begin;
insert into auth.users(id) values ('f109d12f-4bc6-4252-97ac-5a6c6caef721'),('f109d12f-4bc6-4252-97ac-5a6c6caef722');
update public.access_requests set verified=true,status='approved' where user_id in ('f109d12f-4bc6-4252-97ac-5a6c6caef721','f109d12f-4bc6-4252-97ac-5a6c6caef722');
set local role authenticated;
select set_config('request.jwt.claim.sub','f109d12f-4bc6-4252-97ac-5a6c6caef721',true);
insert into public.items(id,kind,data) values('f109d12f-4bc6-4252-97ac-5a6c6caef725','Document','{"id":"f109d12f-4bc6-4252-97ac-5a6c6caef725","type":"Document","title":"Isolation test"}');
update public.items set data=data||'{"title":"Renamed"}' where revision=1;
do $$ begin if (select count(*) from public.items where revision=2)<>1 then raise exception 'owner write failed';end if; end $$;
select set_config('request.jwt.claim.sub','f109d12f-4bc6-4252-97ac-5a6c6caef722',true);
do $$ begin
 if exists(select from public.items) then raise exception 'foreign read';end if;
 update public.items set data=data;
 if found then raise exception 'foreign edit';end if;
 delete from public.items;
 if found then raise exception 'foreign delete';end if;
end $$;
select 'passed' as isolation, has_table_privilege('anon','public.items','select') as anon_select;
rollback;
