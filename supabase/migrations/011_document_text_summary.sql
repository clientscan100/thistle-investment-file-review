-- Pages that list documents only need the length and the opening of the extracted text,
-- not the whole text. Postgres keeps both in step with content_markdown, so existing rows
-- are filled in now and every later write updates them without application code.
-- content_opening's length must match OPENING_LENGTH in lib/iaat/document-types.ts.

begin;

alter table public.client_documents
  add column content_chars integer generated always as (coalesce(char_length(content_markdown), 0)) stored,
  add column content_opening text generated always as (left(content_markdown, 600)) stored;

-- SELECT on client_documents is granted per column, so new columns are unreadable until granted.
grant select (content_chars, content_opening) on public.client_documents to authenticated;

commit;
