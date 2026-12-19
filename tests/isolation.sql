begin;
insert into auth.users(id) values ('f109d12f-4bc6-4252-97ac-5a6c6caef721'),('f109d12f-4bc6-4252-97ac-5a6c6caef722');
update public.access_requests set verified=true,status='approved' where user_id in ('f109d12f-4bc6-4252-97ac-5a6c6caef721','f109d12f-4bc6-4252-97ac-5a6c6caef722');
set local role authenticated;
select set_config('request.jwt.claim.sub','f109d12f-4bc6-4252-97ac-5a6c6caef721',true);
select public.save_workspace_record('{"id":"f109d12f-4bc6-4252-97ac-5a6c6caef725","type":"Note","title":"Isolation test"}');
select public.save_workspace_record('{"id":"f109d12f-4bc6-4252-97ac-5a6c6caef725","type":"Note","title":"Renamed","revision":1}');
do $$ begin if (select count(*) from public.workspace_feed where revision=2)<>1 then raise exception 'owner write failed';end if; end $$;
select set_config('request.jwt.claim.sub','f109d12f-4bc6-4252-97ac-5a6c6caef722',true);
do $$ begin
 if exists(select from public.workspace_feed) then raise exception 'foreign read';end if;
 begin
  perform public.save_workspace_record('{"id":"f109d12f-4bc6-4252-97ac-5a6c6caef725","type":"Note","title":"Other","revision":2}');
  raise exception 'foreign edit';
 exception when raise_exception then if sqlerrm not like 'Record changed%' then raise;end if; end;
 begin
  perform public.save_workspace_record('{"id":"f109d12f-4bc6-4252-97ac-5a6c6caef725","type":"Note","action":"delete","revision":2}');
  raise exception 'foreign delete';
 exception when raise_exception then if sqlerrm not like 'Record changed%' then raise;end if; end;
end $$;
select 'passed' as isolation, has_table_privilege('anon','public.workspace_feed','select') as anon_select;
rollback;
