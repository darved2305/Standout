-- The latest email check for a draft: the instant checks' score and, when the
-- student asked for it, how a founder would read it. Only the server writes it,
-- so the existing row policies and column grants already cover it.

alter table public.outreach
  add column email_check jsonb check (jsonb_typeof(email_check) = 'object' and pg_column_size(email_check) <= 8000);
