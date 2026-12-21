-- Projects sit under a client and group its cases. A case can belong to one
-- project or none. cases.project_ref is kept (unused by new code) so releases
-- that still read it keep working; drop it in a later migration.

begin;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  project_ref text not null check (char_length(project_ref) between 1 and 100),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id)
);
create unique index projects_client_ref_unique on public.projects (client_id, lower(project_ref));
create index projects_company_idx on public.projects (company_id);

create or replace function public.projects_set_company()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_company uuid;
begin
  select c.company_id into v_company from public.clients c where c.id = new.client_id;
  if v_company is null then
    raise exception 'Client not found';
  end if;
  new.company_id := v_company;
  return new;
end;
$$;
create trigger projects_set_company
  before insert or update of client_id on public.projects
  for each row execute function public.projects_set_company();

alter table public.projects enable row level security;
revoke all on public.projects from anon, authenticated;
grant all on public.projects to service_role;

-- Same rules as cases: whole firm reads/creates/edits, owners and admins delete.
grant select, insert, delete on public.projects to authenticated;
grant update (project_ref, updated_at) on public.projects to authenticated;
create policy projects_select on public.projects for select to authenticated
  using (company_id = (select public.current_company_id()));
create policy projects_insert on public.projects for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.clients c
      where c.id = projects.client_id and c.company_id = (select public.current_company_id())
    )
  );
create policy projects_update on public.projects for update to authenticated
  using (company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()));
create policy projects_delete on public.projects for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_company_role()) in ('owner', 'admin')
  );

-- The composite key guarantees a case's project belongs to the same client.
-- Deleting a project leaves its cases in place, without a project.
alter table public.cases
  add column project_id uuid,
  add constraint cases_project_fk foreign key (project_id, client_id)
    references public.projects (id, client_id) on delete set null (project_id);
create index cases_project_idx on public.cases (project_id);
grant update (project_id) on public.cases to authenticated;

-- Turn existing labels into projects.
insert into public.projects (company_id, client_id, project_ref, created_by, created_at)
select distinct on (client_id, lower(btrim(project_ref)))
  company_id, client_id, btrim(project_ref), created_by, created_at
from public.cases
where btrim(coalesce(project_ref, '')) <> ''
order by client_id, lower(btrim(project_ref)), created_at;

update public.cases cs
set project_id = p.id
from public.projects p
where p.client_id = cs.client_id and lower(p.project_ref) = lower(btrim(cs.project_ref));

notify pgrst, 'reload schema';

commit;
