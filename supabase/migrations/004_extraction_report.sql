-- Structured extraction output: every block with its confidence, plus everything that could not be extracted.
-- Written only by the server (service role) when a document is read. Authenticated users can read it through
-- the existing table-level select grant and row-level policy.

alter table public.client_documents
  add column if not exists extraction_report jsonb,
  add column if not exists overall_confidence real check (overall_confidence is null or overall_confidence between 0 and 1),
  add column if not exists gap_count integer not null default 0;
