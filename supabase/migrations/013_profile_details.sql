-- Extra details a person keeps on their own profile: how colleagues see them (job title, phone,
-- professional registration), how dates are shown to them, and which emails they want.
-- Job title is a label only; it never grants access (company_memberships.role does that).
-- Colleagues in the same company can already read each other's profile rows (profiles_select),
-- so phone and registration are visible to them and nobody else.
-- date_format values must match DATE_FORMATS in lib/display-prefs.ts.

begin;

alter table public.profiles
  add column if not exists job_title text check (job_title is null or char_length(job_title) <= 100),
  add column if not exists phone text check (phone is null or char_length(phone) <= 40),
  add column if not exists professional_registration text check (professional_registration is null or char_length(professional_registration) <= 60),
  add column if not exists time_zone text not null default 'Europe/London' check (char_length(time_zone) <= 64),
  add column if not exists date_format text not null default 'short' check (date_format in ('short', 'numeric', 'iso')),
  add column if not exists notify_read_finished boolean not null default false,
  add column if not exists notify_read_failed boolean not null default true;

-- SELECT is already granted on the whole table; UPDATE is granted per column.
grant update (job_title, phone, professional_registration, time_zone, date_format, notify_read_finished, notify_read_failed)
  on public.profiles to authenticated;

commit;
