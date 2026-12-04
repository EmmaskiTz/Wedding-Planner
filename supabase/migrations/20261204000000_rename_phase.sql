-- Rename a checklist phase: every live task in it moves to the new name in one
-- step. Renaming onto a phase that already exists merges the two. Each moved
-- task is stamped with the operator in the activity log by the audit trigger.
create or replace function public.op_rename_phase(p_token text, p_from text, p_to text) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.operators := public._auth(p_token);
  v_to text := public._txt(jsonb_build_object('phase', p_to), 'phase', 60, true);
  v_count int;
begin
  update public.tasks
     set phase = v_to
   where phase = btrim(coalesce(p_from, '')) and deleted_at is null and phase is distinct from v_to;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke all on function public.op_rename_phase(text, text, text) from public, anon, authenticated;
grant execute on function public.op_rename_phase(text, text, text) to anon, authenticated;
