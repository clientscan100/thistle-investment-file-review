-- Filling the IAAT Core Extraction sheet from a case's documents.
-- case_extractions holds what the system found (service role writes only).
-- case_extraction_reviews holds what the auditor decided, so a new run never overwrites it.

begin;

alter table public.client_documents
  add column review_type text check (
    review_type is null or review_type in (
      'suitability_report', 'fact_find', 'meeting_notes', 'risk_questionnaire',
      'illustration', 'research', 'client_agreement', 'fee_agreement', 'other'
    )
  ),
  add column review_included boolean not null default true;
grant update (review_type, review_included) on public.client_documents to authenticated;

create table public.case_extractions (
  case_id uuid primary key references public.cases(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  status text not null check (status in ('running', 'done', 'failed')),
  progress jsonb,
  error text,
  result jsonb,
  started_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index case_extractions_company_idx on public.case_extractions (company_id);

create table public.case_extraction_reviews (
  case_id uuid not null references public.cases(id) on delete cascade,
  answer_key text not null check (char_length(answer_key) between 1 and 200),
  company_id uuid not null references public.companies(id) on delete cascade,
  decision text not null check (decision in ('accepted', 'changed', 'added', 'removed')),
  value text check (value is null or char_length(value) <= 5000),
  found_value text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz not null default now(),
  primary key (case_id, answer_key)
);
create index case_extraction_reviews_company_idx on public.case_extraction_reviews (company_id);

create or replace function public.case_child_set_company()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_company uuid;
begin
  select c.company_id into v_company from public.cases c where c.id = new.case_id;
  if v_company is null then
    raise exception 'Case not found';
  end if;
  new.company_id := v_company;
  return new;
end;
$$;
revoke all on function public.case_child_set_company() from public, anon, authenticated;

create trigger case_extractions_set_company
  before insert or update on public.case_extractions
  for each row execute function public.case_child_set_company();
create trigger case_extraction_reviews_set_company
  before insert or update on public.case_extraction_reviews
  for each row execute function public.case_child_set_company();

alter table public.case_extractions enable row level security;
alter table public.case_extraction_reviews enable row level security;
revoke all on public.case_extractions, public.case_extraction_reviews from anon, authenticated;
grant all on public.case_extractions, public.case_extraction_reviews to service_role;

grant select on public.case_extractions to authenticated;
create policy case_extractions_select on public.case_extractions for select to authenticated
  using (company_id = (select public.current_company_id()));

grant select, insert, update, delete on public.case_extraction_reviews to authenticated;
create policy case_extraction_reviews_select on public.case_extraction_reviews for select to authenticated
  using (company_id = (select public.current_company_id()));
create policy case_extraction_reviews_insert on public.case_extraction_reviews for insert to authenticated
  with check (company_id = (select public.current_company_id()) and reviewed_by = (select auth.uid()));
create policy case_extraction_reviews_update on public.case_extraction_reviews for update to authenticated
  using (company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()) and reviewed_by = (select auth.uid()));
create policy case_extraction_reviews_delete on public.case_extraction_reviews for delete to authenticated
  using (company_id = (select public.current_company_id()));

commit;
