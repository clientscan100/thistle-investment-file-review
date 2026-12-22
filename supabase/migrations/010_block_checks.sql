-- Sections of an extraction the team has checked against the original file: { "<block id>": { by, name, at } }.
-- Kept apart from extraction_report because reading a file again creates new block ids, so the server clears it then.
-- Authenticated users read it through the existing table-level select grant and row policy. Only the server writes it,
-- through set_block_checks below (service role), so a check always carries the real user and time.

alter table public.client_documents
  add column if not exists block_checks jsonb not null default '{}'::jsonb;

alter table public.client_documents
  drop constraint if exists client_documents_block_checks_is_object;
alter table public.client_documents
  add constraint client_documents_block_checks_is_object check (jsonb_typeof(block_checks) = 'object');

-- One atomic update, so two people ticking sections at the same moment cannot overwrite each other.
-- Only a finished read can be checked: while a document is being read again its old block ids are meaningless.
create or replace function public.set_block_checks(
  p_document uuid,
  p_company uuid,
  p_ids text[],
  p_checked boolean,
  p_entry jsonb
)
returns jsonb
language sql
set search_path = public
as $$
  update public.client_documents d
  set block_checks = case
    when p_checked then d.block_checks || coalesce((select jsonb_object_agg(i, p_entry) from unnest(p_ids) as i), '{}'::jsonb)
    else d.block_checks - p_ids
  end
  where d.id = p_document
    and d.company_id = p_company
    and d.extraction_status = 'done'
  returning d.block_checks;
$$;

revoke all on function public.set_block_checks(uuid, uuid, text[], boolean, jsonb) from public, anon, authenticated;
grant execute on function public.set_block_checks(uuid, uuid, text[], boolean, jsonb) to service_role;
