-- How far the current read has got: { stage, unit, done, total }. Null when no read is under way.
-- Written only by the server (service role); authenticated users read it through the existing select grant and policy.

alter table public.client_documents
  add column if not exists extraction_progress jsonb;
