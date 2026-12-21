-- Cases sit under a client; documents are uploaded to a case.
-- Pilot extraction stores the full text content of each document.

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  case_ref text not null check (char_length(case_ref) between 1 and 10),
  project_ref text check (project_ref is null or char_length(project_ref) <= 100),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index cases_client_ref_unique on public.cases (client_id, lower(case_ref));
create index cases_client_idx on public.cases (client_id, created_at desc);
create index cases_company_idx on public.cases (company_id);

-- Keeps company_id consistent with the client's firm.
create or replace function public.cases_set_company()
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
create trigger cases_set_company
  before insert or update of client_id on public.cases
  for each row execute function public.cases_set_company();

alter table public.cases enable row level security;
revoke all on public.cases from anon, authenticated;
grant all on public.cases to service_role;

-- Whole firm can read/create/edit; owners and admins delete (same rule as clients).
grant select, insert, delete on public.cases to authenticated;
grant update (case_ref, project_ref, updated_at) on public.cases to authenticated;
create policy cases_select on public.cases for select to authenticated
  using (company_id = (select public.current_company_id()));
create policy cases_insert on public.cases for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.clients c
      where c.id = cases.client_id and c.company_id = (select public.current_company_id())
    )
  );
create policy cases_update on public.cases for update to authenticated
  using (company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()));
create policy cases_delete on public.cases for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_company_role()) in ('owner', 'admin')
  );

-- Documents now belong to a case (table was empty when this ran).
alter table public.client_documents
  add column case_id uuid not null references public.cases(id) on delete cascade,
  add column content_markdown text,
  add column content_truncated boolean not null default false;
create index client_documents_case_idx on public.client_documents (case_id, created_at desc);

create or replace function public.client_documents_set_company()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_company uuid;
begin
  select c.company_id into v_company from public.clients c where c.id = new.client_id;
  if v_company is null then
    raise exception 'Client not found';
  end if;
  if not exists (select 1 from public.cases cs where cs.id = new.case_id and cs.client_id = new.client_id) then
    raise exception 'Case not found';
  end if;
  new.company_id := v_company;
  return new;
end;
$$;
drop trigger if exists client_documents_set_company on public.client_documents;
create trigger client_documents_set_company
  before insert or update of client_id, case_id on public.client_documents
  for each row execute function public.client_documents_set_company();

drop policy documents_insert on public.client_documents;
create policy documents_insert on public.client_documents for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and exists (
      select 1 from public.cases cs
      where cs.id = client_documents.case_id
        and cs.client_id = client_documents.client_id
        and cs.company_id = (select public.current_company_id())
    )
    and split_part(storage_path, '/', 1) = (select public.current_company_id())::text
  );
