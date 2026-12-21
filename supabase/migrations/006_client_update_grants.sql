-- UPDATE on clients is granted per column. The corporate fields added in 002 were never granted,
-- so every client edit failed with "permission denied for table clients".
-- company_id, created_by and created_at stay read-only; the row policy still limits edits to the user's own firm.
grant update (
  legal_entity_name,
  registered_address,
  company_number,
  primary_contact_name,
  primary_contact_email,
  secondary_contact_name,
  secondary_contact_email
) on public.clients to authenticated;
