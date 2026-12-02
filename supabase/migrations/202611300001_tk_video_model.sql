begin;
alter table public.tk_video_jobs add column if not exists model_name text;
notify pgrst, 'reload schema';
commit;
