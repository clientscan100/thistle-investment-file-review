-- Extra details a company keeps in Company settings: its FCA firm reference number (FRN),
-- registered address, phone and website. All optional. Writes still go through the server
-- action with the service role (authenticated only has SELECT on companies).

begin;

alter table public.companies
  add column if not exists frn text check (frn is null or frn ~ '^[0-9]{6,7}$'),
  add column if not exists address text check (address is null or char_length(address) <= 500),
  add column if not exists phone text check (phone is null or char_length(phone) <= 40),
  add column if not exists website text check (website is null or char_length(website) <= 200);

commit;
