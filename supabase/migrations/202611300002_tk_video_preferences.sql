begin;
alter table public.tk_video_jobs add column if not exists video_preferences jsonb;
notify pgrst, 'reload schema';
commit;
