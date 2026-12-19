-- Apply transactionally after 002. No legacy rows may be stranded.
lock table public.items in access exclusive mode;
do $$ begin
  if exists(select from public.items) then
    raise exception 'Existing items require a reviewed backfill before cutover';
  end if;
end $$;
revoke all on public.items from anon, authenticated, public;
alter table public.items set schema private;
alter table private.items rename to legacy_items;
alter table private.owner_email enable row level security;
create index if not exists request_decisions on public.access_requests(decided_by);

-- Shared identity keeps links and ownership enforceable across modules.
create table public.workspace_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  record_type text not null,
  title text not null check (length(btrim(title)) between 1 and 500),
  notes text not null default '',
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(owner_id,id), unique(owner_id,id,record_type)
);
create trigger record_revision before update on public.workspace_records
for each row execute function public.bump_revision();

create table public.user_preferences (
  name text, theme text not null check(theme in ('Dark','Light','System')),
  timezone text not null, currency text not null,
  widgets text[] check(widgets <@ array['Tasks','Calendar','Projects','Finance','Deadlines','Academics','Research'])
);
create table public.projects (
  status text not null check(status in ('Active','Planned','On hold','Completed')),
  category text, target_date date, repository text, demo text, tags text
);
create table public.courses (
  credits numeric(8,2) not null check(credits>=0),
  points numeric(8,3) check(points between 0 and scale),
  scale numeric(8,3) not null check(scale>0),
  semester text, schedule text, institution text, program text
);
create table public.assessments (
  course_id uuid, kind text, due_date date, grade text,
  status text not null check(status in ('Upcoming','Submitted','Graded'))
);
create table public.datasets (version text, license text, url text, tags text);
create table public.experiments (
  dataset_id uuid, experiment_date date, hypothesis text, method text, results text, url text
);
create table public.papers (
  authors text, doi text, venue text, year integer check(year between 1000 and 9999),
  entry text, status text not null, submission_date date, abstract text, tags text, team text, url text
);
create table public.job_applications (
  organization text not null check(btrim(organization)<>''), status text not null,
  deadline date, interview date, followup date, url text
);
create table public.career_profile_items (kind text, version text, url text, tags text);
create table public.tasks (
  status text not null check(status in ('To do','In progress','Done')),
  priority text not null check(priority in ('High','Medium','Low')),
  due_date date, category text, repeat text check(repeat in ('Daily','Weekly','Never')),
  parent_id uuid, dependency_id uuid, application_id uuid, minutes integer check(minutes>=0),
  tags text, check(repeat not in ('Daily','Weekly') or due_date is not null)
);
create table public.calendar_events (
  event_date date not null, start_time time not null, end_time time not null,
  repeat text check(repeat in ('Never','Daily','Weekly','Monthly')),
  until date, category text, link_id uuid, application_id uuid,
  check(start_time<end_time), check(until>=event_date)
);
create table public.notes (edited_on date, folder text, tags text);
create table public.documents (edited_on date, folder text, tags text);

create table public.financial_accounts (currency text not null);
create table public.budgets (budget_date date not null, category text not null);
create table public.savings_goals (account uuid not null, target_date date not null);
create table public.subscriptions (
  account uuid not null, category text not null, kind text not null check(kind in ('Income','Expense'))
);
create table public.transactions (
  account uuid not null, destination uuid, subscription uuid,
  posted_on date not null, category text,
  kind text not null check(kind in ('Income','Expense','Transfer')),
  recorded_at timestamptz not null, voided_at timestamptz,
  check((kind='Transfer')=(destination is not null)), check(account<>destination)
);

-- Generate identical ownership and record-type constraints for each subtype.
do $$
declare
  t text;
  k text;
begin
  for k,t in select * from (values
    ('Preferences','user_preferences'),
    ('Project','projects'),
    ('Course','courses'),
    ('Assessment','assessments'),
    ('Dataset','datasets'),
    ('Experiment','experiments'),
    ('Paper','papers'),
    ('Application','job_applications'),
    ('ProfileItem','career_profile_items'),
    ('Task','tasks'),
    ('Event','calendar_events'),
    ('Note','notes'),
    ('Document','documents'),
    ('Account','financial_accounts'),
    ('Budget','budgets'),
    ('SavingsGoal','savings_goals'),
    ('Subscription','subscriptions'),
    ('Transaction','transactions')
  ) as kinds(kind,relation) loop
    execute format('alter table public.%I
      add column owner_id uuid not null, add column id uuid not null,
      add column record_type text generated always as (%L::text) stored,
      add primary key(owner_id,id),
      add foreign key(owner_id,id,record_type)
        references public.workspace_records(owner_id,id,record_type) on delete cascade',t,k);
    if k in ('Course','Assessment','Dataset','Experiment','Paper','Application','ProfileItem','Task','Event','Note','Document') then
      execute format('alter table public.%I add column project_id uuid,
        add foreign key(owner_id,project_id) references public.projects(owner_id,id)',t);
    end if;
    if k in ('Subscription','Budget','Transaction','SavingsGoal') then
      execute format('alter table public.%I add column currency text not null,
        add column amount numeric not null check(amount>0 and amount<1e16 and
        amount=round(amount,case currency when ''KWD'' then 3 when ''JPY'' then 0 else 2 end))',t);
    end if;
    if k in ('Account','Subscription','Budget','Transaction','SavingsGoal','Preferences') then
      execute format('alter table public.%I add check(currency in
        (''BDT'',''USD'',''EUR'',''GBP'',''INR'',''CAD'',''AUD'',''SGD'',''JPY'',''KWD''))',t);
    end if;
  end loop;
end $$;
create unique index one_profile on public.user_preferences(owner_id);
create unique index one_doi on public.papers(owner_id, lower(btrim(doi))) where doi is not null;
alter table public.tasks
  add check(id<>parent_id and id<>dependency_id),
  add foreign key(owner_id,parent_id) references public.tasks(owner_id,id),
  add foreign key(owner_id,dependency_id) references public.tasks(owner_id,id),
  add foreign key(owner_id,application_id) references public.job_applications(owner_id,id);
alter table public.calendar_events
  add foreign key(owner_id,link_id) references public.workspace_records(owner_id,id),
  add foreign key(owner_id,application_id) references public.job_applications(owner_id,id);
alter table public.assessments add foreign key(owner_id,course_id) references public.courses(owner_id,id);
alter table public.experiments add foreign key(owner_id,dataset_id) references public.datasets(owner_id,id);
alter table public.financial_accounts add unique(owner_id,id,currency);
alter table public.subscriptions add foreign key(owner_id,account,currency)
  references public.financial_accounts(owner_id,id,currency), add unique(owner_id,id,account,currency);
alter table public.savings_goals add foreign key(owner_id,account,currency)
  references public.financial_accounts(owner_id,id,currency);
alter table public.transactions
  add foreign key(owner_id,account,currency) references public.financial_accounts(owner_id,id,currency),
  add foreign key(owner_id,destination,currency) references public.financial_accounts(owner_id,id,currency),
  add foreign key(owner_id,subscription,account,currency) references public.subscriptions(owner_id,id,account,currency);
create unique index monthly_subscription on public.transactions
  (owner_id,subscription,date_trunc('month',posted_on::timestamp))
  where subscription is not null and voided_at is null;
create unique index monthly_budget on public.budgets
  (owner_id,currency,lower(btrim(category)),date_trunc('month',budget_date::timestamp));
create index task_due on public.tasks(owner_id,due_date,status);
create index event_schedule on public.calendar_events(owner_id,event_date,start_time);
create index ledger_period on public.transactions(owner_id,currency,posted_on);

create table public.record_links (
  owner_id uuid not null, source_id uuid not null, target_id uuid not null,
  primary key(owner_id,source_id,target_id), check(source_id<>target_id),
  foreign key(owner_id,source_id) references public.workspace_records(owner_id,id) on delete cascade,
  foreign key(owner_id,target_id) references public.workspace_records(owner_id,id)
);
create table public.task_completions (
  owner_id uuid not null, task_id uuid not null, occurrence date not null,
  completed_at timestamptz not null default now(),
  primary key(owner_id,task_id,occurrence),
  foreign key(owner_id,task_id) references public.tasks(owner_id,id) on delete cascade
);
create table public.document_versions (
  owner_id uuid not null, document_id uuid not null, version_no integer not null,
  name text not null, uploaded_on date not null, size integer not null check(size between 1 and 1048576),
  content text not null check(left(content,5)='data:' and octet_length(content)<=1400000),
  primary key(owner_id,document_id,version_no),
  foreign key(owner_id,document_id) references public.documents(owner_id,id) on delete cascade
);
alter table public.transactions add column entry_label text not null;
create unique index active_entry on public.transactions
  (owner_id,currency,account,posted_on,kind,amount,lower(btrim(entry_label)),destination)
  nulls not distinct where voided_at is null;
create index reverse_links on public.record_links(owner_id,target_id);

-- Only the verified administrator sees the account directory. Individual users
-- continue to read their own status using the policies from migration 002.
create view public.users with (security_invoker=true) as
select user_id,email,case when is_admin then 'Admin' else 'Member' end as role,
       is_admin,verified,status,requested_at,decided_at
from public.access_requests where (select private.is_owner());
revoke all on public.users from public,anon,authenticated;
grant select on public.users to authenticated;

-- Give the client only read access. Mutations use one atomic operation below.
do $$
declare
  t text;
  fk record;
begin
  foreach t in array array[
    'workspace_records','record_links','document_versions','task_completions',
    'user_preferences','projects','courses','assessments','datasets','experiments','papers','job_applications','career_profile_items','tasks','calendar_events','notes','documents','financial_accounts','budgets','savings_goals','subscriptions','transactions'
  ] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy approved_owner on public.%I for select to authenticated
      using (owner_id=(select auth.uid()) and exists(
        select 1 from public.access_requests where user_id=(select auth.uid())
        and verified and status=''approved''))',t);
    -- Index optional foreign keys so deleting a linked record stays inexpensive.
    for fk in
      select c.conname, a.attname from pg_constraint c
      join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[2]
      where c.conrelid=format('public.%I',t)::regclass and c.contype='f'
        and a.attname not in ('id','source_id','target_id','document_id','task_id')
    loop
      execute format('create index on public.%I(owner_id,%I)',t,fk.attname);
    end loop;
  end loop;
end $$;

-- The API projects typed rows into a lightweight feed. No document bytes here.
create view public.workspace_feed with (security_invoker=true) as
select r.id,r.revision,r.updated_at,r.record_type,r.title,r.notes,
       payload.fields - array['id','owner_id','record_type','entry_label'] as fields,
       array(select l.target_id from public.record_links l
             where l.owner_id=r.owner_id and l.source_id=r.id) as links,
       array(select c.occurrence from public.task_completions c
             where c.owner_id=r.owner_id and c.task_id=r.id order by c.occurrence) as completions,
       (select v.name from public.document_versions v where v.owner_id=r.owner_id
          and v.document_id=r.id order by v.version_no desc limit 1) as filename
from public.workspace_records r join (
  select s.owner_id,s.id,to_jsonb(s) as fields from public.user_preferences s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.projects s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.courses s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.assessments s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.datasets s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.experiments s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.papers s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.job_applications s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.career_profile_items s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.tasks s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.calendar_events s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.notes s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.documents s
  union all
  select s.owner_id,s.id,to_jsonb(s) as fields from public.financial_accounts s
  union all
  select s.owner_id,s.id,to_jsonb(s) || jsonb_build_object('amount',s.amount::text) as fields from public.budgets s
  union all
  select s.owner_id,s.id,to_jsonb(s) || jsonb_build_object('amount',s.amount::text) as fields from public.savings_goals s
  union all
  select s.owner_id,s.id,to_jsonb(s) || jsonb_build_object('amount',s.amount::text) as fields from public.subscriptions s
  union all
  select s.owner_id,s.id,to_jsonb(s) || jsonb_build_object('amount',s.amount::text) as fields from public.transactions s
) payload on payload.owner_id=r.owner_id and payload.id=r.id;
revoke all on public.workspace_feed from public,anon,authenticated;
grant select on public.workspace_feed to authenticated;

-- Only trusted, fixed table identifiers and catalog columns enter the SQL text.
-- Require the caller's verified approval and constrain every write to their UUID.
create function private.persist_record(payload jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare
  account_id uuid := auth.uid();
  rid uuid := (payload->>'id')::uuid;
  k text := payload->>'type';
  expected integer := (payload->>'revision')::integer;
  label text := btrim(payload->>'title');
  fields jsonb := coalesce(payload->'fields','{}'::jsonb);
  attachment jsonb := payload->'attachment';
  target text;
  new_revision integer;
  column_list text;
  assignments text;
  v_no int;
begin
  if account_id is null or not exists (select 1 from public.access_requests
      where user_id=account_id and verified and status='approved') then
    raise exception 'Approval required' using errcode='42501';
  end if;
  target := case k
    when 'Preferences' then 'user_preferences'
    when 'Project' then 'projects'
    when 'Course' then 'courses'
    when 'Assessment' then 'assessments'
    when 'Dataset' then 'datasets'
    when 'Experiment' then 'experiments'
    when 'Paper' then 'papers'
    when 'Application' then 'job_applications'
    when 'ProfileItem' then 'career_profile_items'
    when 'Task' then 'tasks'
    when 'Event' then 'calendar_events'
    when 'Note' then 'notes'
    when 'Document' then 'documents'
    when 'Account' then 'financial_accounts'
    when 'Budget' then 'budgets'
    when 'SavingsGoal' then 'savings_goals'
    when 'Subscription' then 'subscriptions'
    when 'Transaction' then 'transactions'
    else null end;
  if target is null or rid is null or jsonb_typeof(fields)<>'object' then
    raise exception 'Invalid record';
  end if;
  if payload->>'action'='delete' then
    if k='Transaction' then raise exception 'Void a transaction instead'; end if;
    delete from public.workspace_records where owner_id=account_id and id=rid
      and record_type=k and revision=expected;
    if not found then raise exception 'Record changed. Reload before deleting.'; end if;
    return 0;
  end if;

  if expected is null then
    insert into public.workspace_records(owner_id,id,record_type,title,notes)
    values(account_id,rid,k,label,coalesce(payload->>'notes','')) returning revision into new_revision;
  else
    update public.workspace_records set
      title=case when k='Transaction' then title else label end,
      notes=case when k='Transaction' then notes else coalesce(payload->>'notes','') end
    where owner_id=account_id and id=rid and record_type=k and revision=expected
    returning revision into new_revision;
    if not found then raise exception 'Record changed. Reload before editing.';end if;
  end if;

  if k='Transaction' then
    if expected is not null then
      if fields->>'voided_at' is null then raise exception 'Only voids are allowed';end if;
      update public.transactions set voided_at=now()
        where owner_id=account_id and id=rid and voided_at is null;
      if not found then raise exception 'Transaction already voided';end if;
      return new_revision;
    end if;
    fields:=fields || jsonb_build_object('entry_label',label,'recorded_at',now(),'voided_at',null);
  end if;
  if k='Preferences' and not exists (
    select 1 from pg_timezone_names where name=fields->>'timezone'
  ) then raise exception 'Unknown timezone';end if;
  fields:=fields || jsonb_build_object('owner_id',account_id,'id',rid);
  select string_agg(format('%I',attname),',' order by attnum),
         string_agg(format('%I=excluded.%I',attname,attname),',' order by attnum)
           filter(where attname not in ('owner_id','id'))
    into column_list,assignments from pg_attribute
    where attrelid=format('public.%I',target)::regclass
      and attnum>0 and not attisdropped and attgenerated='';
  execute format('insert into public.%1$I (%2$s)
    select %2$s from jsonb_populate_record(null::public.%1$I,$1)
    on conflict(owner_id,id) do update set %3$s',target,column_list,assignments) using fields;

  if k in ('Note','Document') then
    delete from public.record_links where owner_id=account_id and source_id=rid;
    insert into public.record_links(owner_id,source_id,target_id)
      select distinct account_id,rid,value::uuid from jsonb_array_elements_text(payload->'links');
  end if;
  if k='Task' then
    insert into public.task_completions(owner_id,task_id,occurrence)
      select account_id,rid,value::date from jsonb_array_elements_text(payload->'completions')
      on conflict do nothing;
  end if;
  if k='Document' then
    if attachment->>'data' is not null then
      select coalesce(max(version_no),0)+1 into v_no from public.document_versions
        where owner_id=account_id and document_id=rid;
      insert into public.document_versions(owner_id,document_id,version_no,name,uploaded_on,size,content)
      values(account_id,rid,v_no,attachment->>'name',(attachment->>'date')::date,
        (attachment->>'size')::int,attachment->>'data');
    elsif expected is null then raise exception 'A document needs a file'; end if;
  end if;
  return new_revision;
end $$;
revoke all on function private.persist_record(jsonb) from public,anon,authenticated;
grant execute on function private.persist_record(jsonb) to authenticated;
create function public.save_workspace_record(payload jsonb) returns integer
language sql security invoker set search_path='' as $$
 select private.persist_record(payload)
$$;
revoke all on function public.save_workspace_record(jsonb) from public,anon,authenticated;
grant execute on function public.save_workspace_record(jsonb) to authenticated;
notify pgrst,'reload schema';
