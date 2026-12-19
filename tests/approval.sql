begin;
insert into auth.users(id,email,email_confirmed_at) values
('bb81fa51-4a17-4933-91c2-11e19de9aaa1','owner@example.invalid',now()),
('bb81fa51-4a17-4933-91c2-11e19de9aaa2','member@example.invalid',now());
-- Only run in an isolated environment before registering the actual admin.
update public.access_requests set is_admin=true,status='approved'
 where user_id='bb81fa51-4a17-4933-91c2-11e19de9aaa1';
set local role authenticated;
select set_config('request.jwt.claim.sub','bb81fa51-4a17-4933-91c2-11e19de9aaa2',true);
do $$ begin
 if (select count(*) from public.access_requests)<>1 then raise exception 'directory exposed'; end if;
 update public.access_requests set status='approved' where user_id=auth.uid();
 if found then raise exception 'self-approval'; end if;
 begin
   perform public.save_workspace_record(jsonb_build_object('id',auth.uid(),'type','Task','title','test','fields',jsonb_build_object('status','To do','priority','High')));
   raise exception 'pending write';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','bb81fa51-4a17-4933-91c2-11e19de9aaa1',true);
update public.access_requests set status='approved' where user_id='bb81fa51-4a17-4933-91c2-11e19de9aaa2';
select set_config('request.jwt.claim.sub','bb81fa51-4a17-4933-91c2-11e19de9aaa2',true);
select public.save_workspace_record(jsonb_build_object('id',auth.uid(),'type','Task','title','test','fields',jsonb_build_object('status','To do','priority','High')));
do $$ begin if (select count(*) from public.workspace_feed)<>1 then raise exception 'approved read failed'; end if; end $$;
select set_config('request.jwt.claim.sub','bb81fa51-4a17-4933-91c2-11e19de9aaa1',true);
do $$ begin if exists(select from public.workspace_feed) then raise exception 'admin sees private data';end if;end $$;
update public.access_requests set status='revoked' where user_id='bb81fa51-4a17-4933-91c2-11e19de9aaa2';
select set_config('request.jwt.claim.sub','bb81fa51-4a17-4933-91c2-11e19de9aaa2',true);
do $$ begin if exists(select from public.workspace_feed) then raise exception 'revoked read';end if;end $$;
select 'passed' as approval_checks;
rollback;

