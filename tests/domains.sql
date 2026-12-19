-- Run in a disposable test environment. Fixtures are always rolled back.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('88222222-2222-4222-8222-222222222222','operator@example.invalid',now()),('99333333-3333-4333-8333-333333333333','member@example.invalid',now());
update public.access_requests set is_admin=false where is_admin;
update public.access_requests set is_admin=true,status='approved' where user_id='88222222-2222-4222-8222-222222222222';
set local role authenticated;
select set_config('request.jwt.claim.sub','99333333-3333-4333-8333-333333333333',true);
do $$ begin
 if exists(select 1 from public.users) then raise exception 'directory visible'; end if;
 begin
   perform public.save_workspace_record('{}');
   raise exception 'pending write';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','88222222-2222-4222-8222-222222222222',true);
do $$ begin
 if (select count(*) from public.users where user_id in ('88222222-2222-4222-8222-222222222222','99333333-3333-4333-8333-333333333333'))<>2 then raise exception 'directory missing';end if;
end $$;
update public.access_requests set status='approved' where user_id='99333333-3333-4333-8333-333333333333';
select set_config('request.jwt.claim.sub','99333333-3333-4333-8333-333333333333',true);
do $$ begin
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000001","type":"Preferences","title":"Preferences","fields":{"theme":"Dark","timezone":"Asia/Dhaka","currency":"BDT","widgets":["Tasks"]}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000002","type":"Project","title":"Project","fields":{"status":"Active"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000003","type":"Course","title":"Course","fields":{"credits":3,"scale":4}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000004","type":"Assessment","title":"Assessment","fields":{"status":"Graded","course_id":"22000000-0000-4000-8000-000000000003"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000005","type":"Dataset","title":"Dataset","fields":{"version":"1"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000006","type":"Experiment","title":"Experiment","fields":{"dataset_id":"22000000-0000-4000-8000-000000000005"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000007","type":"Paper","title":"Paper","fields":{"status":"Submitted"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000008","type":"Application","title":"Application","fields":{"organization":"QA","status":"Applied"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000009","type":"ProfileItem","title":"ProfileItem","fields":{"kind":"CV version"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000010","type":"Task","title":"Task","fields":{"due_date":"2026-12-20","priority":"High","status":"To do","project_id":"22000000-0000-4000-8000-000000000002"},"completions":["2026-12-19"]}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000011","type":"Event","title":"Event","fields":{"event_date":"2026-12-20","start_time":"09:00","end_time":"10:00","link_id":"22000000-0000-4000-8000-000000000010"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000012","type":"Note","title":"Note","fields":{"folder":"Test"},"links":["22000000-0000-4000-8000-000000000010"]}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000013","type":"Document","title":"Document","fields":{"folder":"Test"},"attachment":{"data":"data:text/plain;base64,QQ==","name":"a.txt","date":"2026-12-20","size":1}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000014","type":"Account","title":"Account","fields":{"currency":"BDT"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000015","type":"Budget","title":"Budget","fields":{"budget_date":"2026-12-20","category":"Food","amount":"100.00","currency":"BDT"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000016","type":"SavingsGoal","title":"SavingsGoal","fields":{"target_date":"2027-01-01","account":"22000000-0000-4000-8000-000000000014","amount":"300","currency":"BDT"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000017","type":"Subscription","title":"Subscription","fields":{"kind":"Income","account":"22000000-0000-4000-8000-000000000014","category":"Pay","amount":"100","currency":"BDT"}}');
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000018","type":"Transaction","title":"Transaction","fields":{"kind":"Income","posted_on":"2026-12-20","account":"22000000-0000-4000-8000-000000000014","subscription":"22000000-0000-4000-8000-000000000017","currency":"BDT","amount":"100.00"}}');
 if (select count(*) from public.workspace_feed)<>18 then raise exception 'feed count';end if;
 if exists(select 1 from public.users) then raise exception 'member directory leak';end if;
 if not exists(select 1 from public.workspace_feed where filename='a.txt') then raise exception 'version missing';end if;
 if not exists(select 1 from public.workspace_feed where cardinality(links)=1) then raise exception 'link missing';end if;
 begin
   perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000002","type":"Project","revision":1,"action":"delete"}');
   raise exception 'deleted linked project';
 exception when foreign_key_violation then null;end;
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000018","type":"Transaction","revision":1,"fields":{"voided_at":"now"}}');
 if not exists(select from public.transactions where voided_at is not null) then raise exception 'void failed';end if;
 perform public.save_workspace_record('{"id":"22000000-0000-4000-8000-000000000009","type":"ProfileItem","revision":1,"action":"delete"}');
 if (select count(*) from public.workspace_feed)<>17 then raise exception 'delete failed';end if;
end $$;
select set_config('request.jwt.claim.sub','88222222-2222-4222-8222-222222222222',true);
do $$ begin if exists(select from public.workspace_feed) or exists(select from public.document_versions)
 then raise exception 'other owner records visible'; end if;end $$;
update public.access_requests set status='revoked' where user_id='99333333-3333-4333-8333-333333333333';
select set_config('request.jwt.claim.sub','99333333-3333-4333-8333-333333333333',true);
do $$ begin if exists(select from public.workspace_feed) then raise exception 'revoked read';end if;end $$;
select 'passed' as domain_checks;
rollback;
