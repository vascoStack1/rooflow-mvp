-- Speech log: every raw transcript with the device (userAgent) and what the parser made of it, so we can see what
-- Android (Chrome) and iPhone (Safari) each make of the speech. Run once in the Supabase SQL Editor. Safe to run again.
-- Everyone who is signed in can add a line; only "kantoor" (app_metadata.role, see roles.sql) can read the log.

create table if not exists public.speech_logs (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  user_id         uuid default auth.uid() references auth.users (id) on delete set null,
  user_email      text not null default '',
  user_agent      text not null default '',   -- navigator.userAgent of the device
  mode            text not null default 'defect' check (mode in ('defect', 'project')),
  source          text not null default 'microfoon',  -- microfoon (speech recognition) or getypt (typed / keyboard dictation)
  raw_transcript  text not null,              -- exactly what the device returned
  alternatives    jsonb,                      -- the recognizer's alternatives per phrase (up to 5 each)
  result_count    integer,                    -- number of defects the parser made of it
  result          jsonb                       -- the parsed defects (part, defect, action, count, measure, roof section)
);

create index if not exists speech_logs_created_idx on public.speech_logs (created_at desc);

-- Details (why the recording stopped, duration, length, number of defects, parsed defects) are in the jsonb column "result".
alter table public.speech_logs enable row level security;

-- Explicit privileges (RLS below decides which rows): a missing grant is a reason for "0 rows" and an error 42501
grant insert, select on public.speech_logs to authenticated;

drop policy if exists "speech_logs_insert" on public.speech_logs;
create policy "speech_logs_insert" on public.speech_logs
  for insert to authenticated
  with check (auth.role() = 'authenticated');

drop policy if exists "speech_logs_select_kantoor" on public.speech_logs;
create policy "speech_logs_select_kantoor" on public.speech_logs
  for select to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' = 'kantoor');

-- No update or delete policies: lines cannot be changed or removed from the app.
-- Handy query for the office:  select created_at, user_agent, result_count, raw_transcript from speech_logs order by created_at desc limit 50;

-- Overview with the details unpacked (only readable by kantoor because of the policy on the table):
create or replace view public.speech_logs_overzicht with (security_invoker = true) as
select
  created_at, user_email, mode, source,
  (result ->> 'aantal')::int            as aantal_gebreken,
  result ->> 'reden_gestopt'            as reden_gestopt,
  (result ->> 'duur_seconden')::int     as duur_seconden,
  (result ->> 'lengte_tekens')::int     as lengte_tekens,
  (result ->> 'aantal_woorden')::int    as aantal_woorden,
  user_agent, raw_transcript, result
from public.speech_logs;
grant select on public.speech_logs_overzicht to authenticated;
