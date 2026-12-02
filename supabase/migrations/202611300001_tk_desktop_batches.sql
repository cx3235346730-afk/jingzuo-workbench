begin;
alter table public.tk_video_jobs
  add column desktop_lease boolean not null default false;

-- Traditional browser workers still use one exclusive job per account.
drop index public.tk_one_active_job;
create unique index tk_one_active_job on public.tk_video_jobs(account)
  where not desktop_lease and phase not in ('queued','completed','failed','closed');

create function public.tk_desktop_claim(p_account text) returns public.tk_video_jobs
language plpgsql set search_path = public as $$
declare j tk_video_jobs;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_account,0));
  if exists(select 1 from tk_video_jobs where account=p_account and
    ((not desktop_lease and expires_at>clock_timestamp()) or
    (phase='manual' and reason='请在执行机的同一浏览器中确认店铺并完成人工验证。'))) then return null; end if;
  if (select count(*) from tk_video_jobs where account=p_account and desktop_lease and expires_at>clock_timestamp()) >= 3 then return null; end if;
  select * into j from tk_video_jobs where account=p_account
    and phase not in ('manual','closed','completed','failed') and
    (expires_at is null or expires_at<=clock_timestamp())
    order by (phase='queued'),created_at,id limit 1 for update;
  if j.id is null then return null; end if;
  update tk_video_jobs set desktop_lease=true,phase=case when phase='queued' then 'preparing' else phase end,
    attempts=attempts+1,lease=gen_random_uuid(),expires_at=clock_timestamp()+interval '2 minutes',updated_at=now()
    where id=j.id returning * into j;
  insert into tk_video_events(job_id,phase,message) values(j.id,j.phase,'桌面执行机已领取');
  return j;
end $$;

revoke all on function public.tk_desktop_claim(text) from public,anon,authenticated;
grant execute on function public.tk_desktop_claim(text) to service_role;
notify pgrst,'reload schema';
commit;
