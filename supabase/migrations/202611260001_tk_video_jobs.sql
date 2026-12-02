begin;

create table public.tk_video_jobs (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  account text not null,
  product text not null,
  prompt text not null,
  inputs jsonb not null,
  fingerprint text not null,
  phase text not null default 'queued' check (phase in ('queued','preparing','reconcile','generating','downloading','uploading','manual','completed','failed','closed')),
  resume_phase text,
  platform_id text,
  expected_ids text[] not null default '{}',
  outputs jsonb not null default '{}',
  reason text,
  attempts integer not null default 0,
  review text not null default 'pending' check (review in ('pending','accepted','rejected')),
  lease uuid,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(account, platform_id)
);
create index tk_queue_order on public.tk_video_jobs(account, created_at, id)
  where phase not in ('completed','failed','closed');
create index tk_jobs_owner on public.tk_video_jobs(owner_id, created_at desc);
create unique index tk_one_active_job on public.tk_video_jobs(account)
  where phase not in ('queued','completed','failed','closed');

create table public.tk_video_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.tk_video_jobs(id),
  phase text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create index tk_events_job on public.tk_video_events(job_id,id);
alter table public.tk_video_jobs enable row level security;
alter table public.tk_video_events enable row level security;
revoke all on public.tk_video_jobs, public.tk_video_events from public, anon, authenticated;
grant select, insert, update on public.tk_video_jobs to service_role;
grant select, insert on public.tk_video_events to service_role;
grant usage on sequence public.tk_video_events_id_seq to service_role;

-- The oldest unfinished job owns this account even while paused or its VM is offline.
create function public.tk_claim(p_account text) returns public.tk_video_jobs
language plpgsql set search_path = public as $$
declare j tk_video_jobs;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_account, 0));
  select * into j from tk_video_jobs where account=p_account and phase not in ('completed','failed','closed')
    order by (phase='queued'),created_at,id limit 1 for update;
  if j.id is null or j.phase='manual' or j.expires_at > clock_timestamp() then return null; end if;
  update tk_video_jobs set phase=case when phase='queued' then 'preparing' else phase end,
    attempts=attempts+1, lease=gen_random_uuid(), expires_at=clock_timestamp()+interval '2 minutes', updated_at=now()
    where id=j.id returning * into j;
  insert into tk_video_events(job_id,phase,message) values(j.id,j.phase,'执行机已领取任务');
  return j;
end $$;

create function public.tk_step(p_job uuid, p_lease uuid, p_op text, p_data jsonb)
returns public.tk_video_jobs language plpgsql set search_path = public as $$
declare j tk_video_jobs; ids text[]; result_id text; msg text;
begin
  select * into j from tk_video_jobs where id=p_job for update;
  if j.id is null or p_lease is null or j.lease is distinct from p_lease or j.expires_at <= clock_timestamp()
    then raise exception 'lease lost'; end if;
  if p_op='heartbeat' then
    update tk_video_jobs set expires_at=clock_timestamp()+interval '2 minutes' where id=j.id returning * into j;
    return j;
  elsif p_op='arm' and j.phase='preparing' then
    -- Persist before the one irreversible browser click. Never grant the same permit twice.
    j.phase:='reconcile'; msg:='即将提交，恢复时须先核对商家后台';
  elsif p_op='receipt' and j.phase='reconcile' and length(p_data->>'platformId') between 1 and 200 then
    j.platform_id:=p_data->>'platformId'; j.phase:='generating'; msg:='已取得商家任务编号';
  elsif p_op='manifest' and j.phase='generating' then
    select array_agg(value order by ordinality) into ids from jsonb_array_elements_text(p_data->'ids') with ordinality;
    if coalesce(cardinality(ids),0)=0 or exists(select 1 from unnest(ids) x group by x having count(*)>1)
       or exists(select 1 from unnest(ids) x where x is null or length(x) not between 1 and 200)
      then raise exception 'invalid result list'; end if;
    j.expected_ids:=ids; j.phase:='downloading'; msg:='已核对成片清单';
  elsif p_op='downloaded' and j.phase='downloading' then
    j.phase:='uploading'; msg:='全部成片已下载并验证';
  elsif p_op='stored' and j.phase='uploading' then
    result_id:=p_data->>'id';
    if result_id is null or not (result_id=any(j.expected_ids)) then raise exception 'unexpected result'; end if;
    if j.outputs ? result_id then
      if j.outputs->result_id is distinct from p_data then raise exception 'result conflict'; end if;
      return j;
    end if;
    j.outputs:=j.outputs || jsonb_build_object(result_id,p_data);
    msg:='成片已写入私有存储';
    if j.outputs ?& j.expected_ids then j.phase:='completed'; end if;
  elsif p_op='pause' and j.phase in ('preparing','reconcile','generating','downloading','uploading') then
    j.resume_phase:=j.phase; j.phase:='manual'; j.reason:=p_data->>'reason'; msg:=j.reason;
  elsif p_op='failed' and j.phase='generating' then
    j.phase:='failed'; j.reason:=p_data->>'reason'; msg:=j.reason;
  else
    raise exception 'invalid transition';
  end if;
  update tk_video_jobs set phase=j.phase, platform_id=j.platform_id, expected_ids=j.expected_ids,
    outputs=j.outputs, reason=j.reason, resume_phase=j.resume_phase, updated_at=now(),
    lease=case when j.phase in ('manual','completed','failed') then null else j.lease end,
    expires_at=case when j.phase in ('manual','completed','failed') then null else clock_timestamp()+interval '2 minutes' end
    where id=j.id returning * into j;
  insert into tk_video_events(job_id,phase,message) values(j.id,j.phase,msg);
  return j;
end $$;

create function public.tk_resume(p_job uuid, p_owner uuid, p_platform text) returns void
language plpgsql set search_path = public as $$
declare j tk_video_jobs;
begin
  select * into j from tk_video_jobs where id=p_job and owner_id=p_owner for update;
  if j.phase is distinct from 'manual' then raise exception 'not paused'; end if;
  if p_platform is not null and (j.resume_phase <> 'reconcile' or length(p_platform) not between 1 and 200) then
    raise exception 'unexpected platform ID';
  end if;
  -- A manually matched receipt is rechecked against the product and shop by the VM.
  update tk_video_jobs set phase=case when p_platform is null then resume_phase else 'generating' end,
    platform_id=coalesce(p_platform,platform_id), resume_phase=null,reason=null,updated_at=now() where id=j.id;
  insert into tk_video_events(job_id,phase,message) values(j.id,j.resume_phase,'提交人已请求恢复');
end $$;

revoke all on function public.tk_claim(text), public.tk_step(uuid,uuid,text,jsonb), public.tk_resume(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.tk_claim(text), public.tk_step(uuid,uuid,text,jsonb), public.tk_resume(uuid,uuid,text) to service_role;

create function public.tk_close_unsubmitted(p_job uuid, p_owner uuid) returns void
language plpgsql set search_path = public as $$
declare msg text := '提交人已在商家后台核实未创建任务，结束本次排队';
begin
  update tk_video_jobs set phase='closed',reason=msg,resume_phase=null,updated_at=now()
    where id=p_job and owner_id=p_owner and phase='manual' and resume_phase='reconcile' and platform_id is null;
  if not found then raise exception 'job cannot be closed'; end if;
  insert into tk_video_events(job_id,phase,message) values(p_job,'closed',msg);
end $$;
revoke all on function public.tk_close_unsubmitted(uuid,uuid) from public,anon,authenticated;
grant execute on function public.tk_close_unsubmitted(uuid,uuid) to service_role;

insert into storage.buckets(id,name,public,file_size_limit)
values('tk-seller-videos','tk-seller-videos',false,134217728);
commit;
