alter table public.cases drop constraint cases_case_ref_check;
alter table public.cases
  add constraint cases_case_ref_check check (char_length(case_ref) between 1 and 50);
