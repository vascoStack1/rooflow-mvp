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

alter table public.speech_logs enable row level security;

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
