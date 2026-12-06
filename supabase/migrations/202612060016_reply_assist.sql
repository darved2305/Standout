-- What the reply assistant concluded about a reply. Only the server writes these.

alter table public.outreach
  add column reply_intent text check (reply_intent in ('meeting', 'interested', 'question', 'referral', 'not_now', 'decline', 'auto_reply', 'unclear')),
  add column reply_suggestion text check (char_length(reply_suggestion) <= 900),
  add column reply_analysed_at timestamptz;
