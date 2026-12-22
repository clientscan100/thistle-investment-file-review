-- Drop the old free-text project reference from cases.
-- Cases now point at a row in public.projects through cases.project_id (migration 005).
-- Before running: every case with an old value must already be linked to a project.
do $$
begin
  if exists (
    select 1 from public.cases
    where btrim(coalesce(project_ref, '')) <> '' and project_id is null
  ) then
    raise exception 'Some cases still have an old project_ref and no project_id. Re-run the backfill in 005_projects.sql first.';
  end if;
end $$;

alter table public.cases drop column if exists project_ref;
