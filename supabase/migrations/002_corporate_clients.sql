-- Clients are corporate entities, not individuals.
-- The clients table was empty when this ran, so personal columns are dropped without a data move.
begin;

alter table public.clients
  add column legal_entity_name text,
  add column registered_address text,
  add column company_number text,
  add column primary_contact_name text,
  add column primary_contact_email text,
  add column secondary_contact_name text,
  add column secondary_contact_email text;

-- Safety net for any rows that might exist: carry the old name across.
update public.clients
set legal_entity_name = trim(first_name || ' ' || last_name)
where legal_entity_name is null;

alter table public.clients
  alter column legal_entity_name set not null,
  add constraint clients_legal_entity_name_len check (char_length(legal_entity_name) between 1 and 200),
  add constraint clients_registered_address_len check (registered_address is null or char_length(registered_address) <= 500),
  add constraint clients_company_number_len check (company_number is null or char_length(company_number) <= 20),
  add constraint clients_primary_contact_name_len check (primary_contact_name is null or char_length(primary_contact_name) <= 200),
  add constraint clients_primary_contact_email_len check (primary_contact_email is null or char_length(primary_contact_email) <= 254),
  add constraint clients_secondary_contact_name_len check (secondary_contact_name is null or char_length(secondary_contact_name) <= 200),
  add constraint clients_secondary_contact_email_len check (secondary_contact_email is null or char_length(secondary_contact_email) <= 254);

drop index if exists public.clients_company_idx;

alter table public.clients
  drop column first_name,
  drop column last_name,
  drop column email,
  drop column phone,
  drop column date_of_birth;

create index clients_company_idx on public.clients (company_id, legal_entity_name);

commit;
