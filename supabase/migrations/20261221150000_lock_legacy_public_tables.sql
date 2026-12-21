-- The original prototype tables are no longer used by the Education app.
-- Remove public browser access while keeping every existing row.
begin;
revoke all on table public.training_sessions, public.attendance_records from public, anon, authenticated;
do $$ declare p record; begin
 for p in select policyname, tablename from pg_policies
   where schemaname='public' and tablename in ('training_sessions','attendance_records') loop
  execute format('drop policy %I on public.%I', p.policyname, p.tablename);
 end loop;
end $$;
comment on table public.training_sessions is 'Legacy prototype data, retained read-only for administrators. Not used by the Education app.';
comment on table public.attendance_records is 'Legacy prototype data, retained read-only for administrators. Not used by the Education app.';
commit;
