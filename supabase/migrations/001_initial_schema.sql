-- Firms, members, invitations, client records, client documents and the
-- data point catalogue. Writes to firm/membership/invitation tables go through
-- server actions using the service role after an explicit role check, so the
-- authenticated role only gets SELECT on those tables.

begin;

-- ---------------------------------------------------------------------------
-- Firms
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  sso_enabled boolean not null default false,
  sso_domain text check (sso_domain is null or sso_domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  sso_tenant_id text check (sso_tenant_id is null or sso_tenant_id ~ '^[0-9a-f-]{36}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index companies_sso_domain_enabled_uidx
  on public.companies (lower(sso_domain)) where sso_enabled;

-- ---------------------------------------------------------------------------
-- Profiles (auto-created on signup)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text check (full_name is null or char_length(full_name) <= 200),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Memberships: one ACTIVE firm per user
-- ---------------------------------------------------------------------------
create table public.company_memberships (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create unique index company_memberships_one_active_uidx
  on public.company_memberships (user_id) where status = 'active';
create index company_memberships_user_idx on public.company_memberships (user_id);

create table public.company_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  email text not null check (email = lower(email) and email like '%@%'),
  role text not null check (role in ('admin', 'member')),
  token uuid not null unique default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);
create index company_invitations_company_idx on public.company_invitations (company_id);
create unique index company_invitations_pending_uidx
  on public.company_invitations (company_id, email) where status = 'pending';

create table public.company_audit_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index company_audit_log_company_idx on public.company_audit_log (company_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers (security definer, pinned search_path)
-- ---------------------------------------------------------------------------
create or replace function public.current_company_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.company_id from public.company_memberships m
  where m.user_id = auth.uid() and m.status = 'active'
  limit 1
$$;

create or replace function public.current_company_role()
returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.company_memberships m
  where m.user_id = auth.uid() and m.status = 'active'
  limit 1
$$;

revoke all on function public.current_company_id() from public, anon;
revoke all on function public.current_company_role() from public, anon;
grant execute on function public.current_company_id() to authenticated, service_role;
grant execute on function public.current_company_role() to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 100),
  last_name text not null check (char_length(last_name) between 1 and 100),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  date_of_birth date,
  reference text check (reference is null or char_length(reference) <= 100),
  notes text check (notes is null or char_length(notes) <= 5000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_company_idx on public.clients (company_id, last_name);

-- ---------------------------------------------------------------------------
-- Data point catalogue (definitions only, no client data)
-- ---------------------------------------------------------------------------
create table public.data_point_definitions (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  label text not null,
  category text not null,
  description text,
  sort_order int not null default 0
);

-- ---------------------------------------------------------------------------
-- Client documents
-- ---------------------------------------------------------------------------
create table public.client_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  uploaded_by uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 1 and 255),
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'running', 'done', 'failed')),
  extraction_error text,
  data_points jsonb not null default '{}'::jsonb,
  extracted_at timestamptz,
  created_at timestamptz not null default now()
);
create index client_documents_client_idx on public.client_documents (client_id, created_at desc);
create index client_documents_company_idx on public.client_documents (company_id);

-- Keeps company_id consistent with the client's firm.
create or replace function public.client_documents_set_company()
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
create trigger client_documents_set_company
  before insert or update of client_id on public.client_documents
  for each row execute function public.client_documents_set_company();

-- ---------------------------------------------------------------------------
-- RLS + grants
-- ---------------------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.company_memberships enable row level security;
alter table public.company_invitations enable row level security;
alter table public.company_audit_log enable row level security;
alter table public.clients enable row level security;
alter table public.data_point_definitions enable row level security;
alter table public.client_documents enable row level security;

revoke all on public.companies, public.profiles, public.company_memberships,
  public.company_invitations, public.company_audit_log, public.clients,
  public.data_point_definitions, public.client_documents from anon, authenticated;

grant all on public.companies, public.profiles, public.company_memberships,
  public.company_invitations, public.company_audit_log, public.clients,
  public.data_point_definitions, public.client_documents to service_role;

-- companies: members read their own firm; all writes via service role.
grant select on public.companies to authenticated;
create policy companies_select on public.companies for select to authenticated
  using (id = (select public.current_company_id()));

-- profiles: read own + colleagues; update own name only.
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.company_memberships m
      where m.user_id = profiles.id
        and m.company_id = (select public.current_company_id())
    )
  );
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- memberships: colleagues visible; writes via service role.
grant select on public.company_memberships to authenticated;
create policy memberships_select on public.company_memberships for select to authenticated
  using (company_id = (select public.current_company_id()) or user_id = (select auth.uid()));

-- invitations + audit: owners/admins only.
grant select on public.company_invitations to authenticated;
create policy invitations_select on public.company_invitations for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_company_role()) in ('owner', 'admin')
  );

grant select on public.company_audit_log to authenticated;
create policy audit_select on public.company_audit_log for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_company_role()) in ('owner', 'admin')
  );

-- clients: whole firm can read/create/edit; owners/admins delete.
grant select, insert, delete on public.clients to authenticated;
grant update (first_name, last_name, email, phone, date_of_birth, reference, notes, updated_at) on public.clients to authenticated;
create policy clients_select on public.clients for select to authenticated
  using (company_id = (select public.current_company_id()));
create policy clients_insert on public.clients for insert to authenticated
  with check (company_id = (select public.current_company_id()) and created_by = (select auth.uid()));
create policy clients_update on public.clients for update to authenticated
  using (company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()));
create policy clients_delete on public.clients for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_company_role()) in ('owner', 'admin')
  );

-- catalogue: definitions are readable by any signed-in user.
grant select on public.data_point_definitions to authenticated;
create policy data_point_definitions_read on public.data_point_definitions for select to authenticated
  using (true);

-- documents: firm-scoped.
grant select, insert, delete on public.client_documents to authenticated;
grant update (data_points) on public.client_documents to authenticated;
create policy documents_select on public.client_documents for select to authenticated
  using (company_id = (select public.current_company_id()));
create policy documents_insert on public.client_documents for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and exists (
      select 1 from public.clients c
      where c.id = client_documents.client_id
        and c.company_id = (select public.current_company_id())
    )
    and split_part(storage_path, '/', 1) = (select public.current_company_id())::text
  );
create policy documents_update on public.client_documents for update to authenticated
  using (company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()));
create policy documents_delete on public.client_documents for delete to authenticated
  using (company_id = (select public.current_company_id()));

-- ---------------------------------------------------------------------------
-- Storage: private bucket, first path segment = firm id
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-documents', 'client-documents', false, 26214400,
  array[
    'application/pdf',
    'image/png', 'image/jpeg', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
on conflict (id) do nothing;

create policy client_documents_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'client-documents' and (storage.foldername(name))[1] = (select public.current_company_id())::text);
create policy client_documents_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'client-documents' and (storage.foldername(name))[1] = (select public.current_company_id())::text);
create policy client_documents_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'client-documents' and (storage.foldername(name))[1] = (select public.current_company_id())::text);

-- ---------------------------------------------------------------------------
-- Default data point catalogue for investment file review
-- ---------------------------------------------------------------------------
insert into public.data_point_definitions (key, label, category, description, sort_order) values
  ('client.full_name', 'Client full name', 'Client', 'Full legal name of the client', 10),
  ('client.dob', 'Date of birth', 'Client', 'DD/MM/YYYY', 20),
  ('client.ni_number', 'National Insurance number', 'Client', null, 30),
  ('client.address', 'Address', 'Client', 'Full postal address including postcode', 40),
  ('client.marital_status', 'Marital status', 'Client', null, 50),
  ('client.employment_status', 'Employment status', 'Client', null, 60),
  ('client.annual_income', 'Annual income', 'Client', 'Gross annual income, plain number', 70),
  ('client.tax_status', 'Tax band', 'Client', 'e.g. Basic, Higher, Additional rate', 80),
  ('advice.date', 'Date of advice', 'Advice', 'DD/MM/YYYY', 100),
  ('advice.adviser_name', 'Adviser name', 'Advice', null, 110),
  ('advice.objectives', 'Investment objectives', 'Advice', 'Client objectives in brief', 120),
  ('advice.time_horizon', 'Investment time horizon', 'Advice', 'e.g. 10 years', 130),
  ('advice.attitude_to_risk', 'Attitude to risk', 'Advice', 'Risk profile wording or score', 140),
  ('advice.capacity_for_loss', 'Capacity for loss', 'Advice', null, 150),
  ('advice.recommendation', 'Recommendation summary', 'Advice', 'What was recommended, in brief', 160),
  ('advice.vulnerability', 'Vulnerability indicators', 'Advice', 'Any noted vulnerability', 170),
  ('product.provider', 'Product provider', 'Product', null, 200),
  ('product.platform', 'Platform', 'Product', null, 210),
  ('product.wrapper', 'Tax wrapper', 'Product', 'e.g. ISA, GIA, SIPP, Bond', 220),
  ('product.policy_number', 'Policy / account number', 'Product', null, 230),
  ('product.current_value', 'Current value', 'Product', 'Plain number', 240),
  ('product.amount_invested', 'Amount invested', 'Product', 'Lump sum or total invested, plain number', 250),
  ('product.regular_contribution', 'Regular contribution', 'Product', 'Amount and frequency', 260),
  ('product.funds', 'Funds / portfolio', 'Product', 'Fund names or model portfolio', 270),
  ('charges.ongoing_fund', 'Ongoing fund charge (OCF)', 'Charges', 'Percentage', 300),
  ('charges.platform', 'Platform charge', 'Charges', 'Percentage or amount', 310),
  ('charges.initial_advice', 'Initial advice fee', 'Charges', 'Percentage or amount', 320),
  ('charges.ongoing_advice', 'Ongoing advice fee', 'Charges', 'Percentage or amount', 330)
on conflict (key) do nothing;

commit;
