begin;
create table public.tk_desktop_presence (
  account text primary key,
  seen_at timestamptz not null
);
create table public.tk_desktop_reservations (
  id uuid primary key,
  account text not null,
  owner_id uuid not null,
  fingerprint text not null,
  until_at timestamptz not null
);
alter table public.tk_desktop_presence enable row level security;
alter table public.tk_desktop_reservations enable row level security;
revoke all on public.tk_desktop_presence, public.tk_desktop_reservations from public,anon,authenticated;
grant select,insert,update,delete on public.tk_desktop_presence, public.tk_desktop_reservations to service_role;

-- Keep presence independent of individual job leases, including while the shop is idle.
alter function public.tk_desktop_claim(text) rename to tk_desktop_claim_available;
create function public.tk_desktop_claim(p_account text) returns public.tk_video_jobs
language plpgsql set search_path=public as $$
begin
  insert into tk_desktop_presence(account,seen_at) values(p_account,clock_timestamp())
    on conflict(account) do update set seen_at=excluded.seen_at;
  return tk_desktop_claim_available(p_account);
end $$;

create function public.tk_desktop_reserve(p_id uuid,p_owner uuid,p_account text,p_fingerprint text)
returns text language plpgsql set search_path=public as $$
declare reservation tk_desktop_reservations;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_account,0));
  delete from tk_desktop_reservations where account=p_account and until_at<=clock_timestamp();
  select * into reservation from tk_desktop_reservations where id=p_id;
  if found then
    if (reservation.account,reservation.owner_id,reservation.fingerprint) is distinct from
       (p_account,p_owner,p_fingerprint) then return 'conflict'; end if;
    update tk_desktop_reservations set until_at=clock_timestamp()+interval '5 minutes' where id=p_id;
    return 'ok';
  end if;
  if exists(select 1 from tk_video_jobs where account=p_account and phase='manual'
    and reason='请在执行机的同一浏览器中确认店铺并完成人工验证。') then return 'session'; end if;
  if not exists(select 1 from tk_desktop_presence where account=p_account and seen_at>clock_timestamp()-interval '40 seconds')
    and not exists(select 1 from tk_video_jobs where account=p_account and desktop_lease and expires_at>clock_timestamp())
    then return 'offline'; end if;
  if (select count(*) from tk_video_jobs where account=p_account and phase not in ('manual','failed','closed','completed'))
    + (select count(*) from tk_desktop_reservations where account=p_account)>=3 then return 'full'; end if;
  insert into tk_desktop_reservations values(p_id,p_account,p_owner,p_fingerprint,clock_timestamp()+interval '5 minutes');
  return 'ok';
end $$;

create function public.tk_desktop_accept_reserved() returns trigger
language plpgsql set search_path=public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.account,0));
  delete from tk_desktop_reservations where id=new.id and owner_id=new.owner_id and account=new.account
    and fingerprint=new.fingerprint and until_at>clock_timestamp();
  if not found then raise exception 'desktop reservation expired'; end if;
  return new;
end $$;
create trigger tk_desktop_accept_reserved after insert on public.tk_video_jobs for each row
  when (new.desktop_lease) execute function public.tk_desktop_accept_reserved();
revoke all on function public.tk_desktop_claim(text), public.tk_desktop_reserve(uuid,uuid,text,text),
  public.tk_desktop_accept_reserved() from public,anon,authenticated;
grant execute on function public.tk_desktop_claim(text), public.tk_desktop_reserve(uuid,uuid,text,text)
  to service_role;
notify pgrst,'reload schema';
commit;

