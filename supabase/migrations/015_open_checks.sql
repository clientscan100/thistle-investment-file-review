-- Sections still waiting to be checked, split by why, so the case page can show
-- "N don't match" apart from "N read from images" without loading the whole report.
--
-- The rule must match checkReason() in lib/documents/report.ts:
--   mismatch   = the section did not match the file's own text (always counted)
--   image      = read from an image with nothing to check against, and holds data:
--                a table, form field or signature, or any other section with a figure in it.
--                Headings and headers/footers are never counted.
-- Sections in block_checks have been signed off and are not counted.
--
-- Postgres stores the result and refreshes it whenever extraction_report or block_checks change.
-- If this function is ever changed, existing rows keep the old value until those columns are
-- written again, so recreate the column in the same migration.

begin;

create or replace function public.document_open_checks(report jsonb, checks jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'mismatch', count(*) filter (where b->>'verification' = 'mismatch'),
    'image', count(*) filter (
      where b->>'verification' = 'ai_read_unverified'
        and coalesce(b->>'kind', '') not in ('heading', 'header_footer')
        and (b->>'kind' in ('table', 'form_field', 'signature') or coalesce(b->>'markdown', '') ~ '[0-9]')
    )
  )
  from jsonb_array_elements(
    case when jsonb_typeof(report->'blocks') = 'array' then report->'blocks' else '[]'::jsonb end
  ) as b
  where not (coalesce(checks, '{}'::jsonb) ? (b->>'id'))
$$;

alter table public.client_documents
  add column open_checks jsonb generated always as (
    case when extraction_report is null then null
    else public.document_open_checks(extraction_report, block_checks) end
  ) stored;

-- SELECT on client_documents is granted per column, so new columns are unreadable until granted.
grant select (open_checks) on public.client_documents to authenticated;

commit;
