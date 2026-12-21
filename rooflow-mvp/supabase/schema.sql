-- RooFlow database schema
-- Run this once in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query -> paste -> Run).
-- It is safe to run again: tables, policies and the storage bucket are only created when missing.

create extension if not exists pgcrypto;

-- ============================================================================
-- Tables
-- ============================================================================

create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,                -- Projectnaam, e.g. "VvE Damrak"
  client      text not null default '',     -- Opdrachtgever
  address     text not null default '',
  city        text not null default '',
  contact     text not null default '',
  phone       text not null default '',
  roof_type   text not null default '',
  area        numeric,                      -- m2
  notes       text not null default '',
  completed   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);

-- Dakvlakken
create table if not exists public.roof_sections (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  name        text not null,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);
create index if not exists roof_sections_project_idx on public.roof_sections (project_id);

-- Gebreken
create table if not exists public.defects (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid references public.projects (id) on delete cascade,        -- null = loose defect
  -- If a roof section is deleted the defect keeps its name in roof_section_name
  roof_section_id   uuid references public.roof_sections (id) on delete set null,
  roof_section_name text not null default '',
  project_name      text not null default '',
  location          jsonb not null default '{}'::jsonb,  -- {projectName, client, address, city}
  category          text not null default '',
  component         text not null default '',            -- Onderdeel
  defect            text not null default '',            -- Gebrek
  action            text not null default '',
  size              numeric not null default 0,          -- length, area or length (m1)
  width             numeric,
  unit              text not null default '',
  material          text not null default '',
  brand             text not null default '',
  tags              jsonb not null default '[]'::jsonb,  -- Eigenschappen
  count             integer,                             -- empty until the inspector fills it in
  note              text not null default '',
  status            text not null default 'Te controleren'
                    check (status in ('Te controleren', 'Gecontroleerd', 'Definitief')),
  photo_path        text,                                -- path in bucket "defect-photos": projectId/defectId.jpg
  source            text not null default 'vast' check (source in ('vast', 'spraak', 'foto')),
  suggested_type    text not null default '',            -- defect type spoken by a roofer that is not in the lists yet
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid references auth.users (id) default auth.uid()
);
-- For databases that were created before this column existed
alter table public.defects add column if not exists suggested_type text not null default '';
-- Baudex codes and optional count: see baudex-v2.sql

create index if not exists defects_project_idx on public.defects (project_id);
create index if not exists defects_created_idx on public.defects (created_at desc);

-- Agenda
create table if not exists public.appointments (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  date        date not null,
  time        text not null check (time ~ '^\d{2}:\d{2}$'),   -- HH:MM
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);
create index if not exists appointments_date_idx on public.appointments (date);
create index if not exists appointments_project_idx on public.appointments (project_id);

-- Beheerde lijsten (merken, materialen, gebreken, ...): one row. No row = the defaults from gebreken.json.
create table if not exists public.lists (
  id          uuid primary key default gen_random_uuid(),
  singleton   boolean not null default true unique check (singleton),
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) default auth.uid()
);

-- ============================================================================
-- updated_at
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'roof_sections', 'defects', 'appointments', 'lists'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ============================================================================
-- Row Level Security: every signed-in user may read and write everything, anonymous users nothing
-- ============================================================================

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'roof_sections', 'defects', 'appointments', 'lists'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "%1$s_select" on public.%1$I', t);
    execute format('create policy "%1$s_select" on public.%1$I for select to authenticated using (auth.role() = ''authenticated'')', t);

    execute format('drop policy if exists "%1$s_insert" on public.%1$I', t);
    execute format('create policy "%1$s_insert" on public.%1$I for insert to authenticated with check (auth.role() = ''authenticated'')', t);

    execute format('drop policy if exists "%1$s_update" on public.%1$I', t);
    execute format('create policy "%1$s_update" on public.%1$I for update to authenticated using (auth.role() = ''authenticated'') with check (auth.role() = ''authenticated'')', t);

    execute format('drop policy if exists "%1$s_delete" on public.%1$I', t);
    execute format('create policy "%1$s_delete" on public.%1$I for delete to authenticated using (auth.role() = ''authenticated'')', t);
  end loop;
end;
$$;

-- ============================================================================
-- Storage: private bucket for defect photos
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('defect-photos', 'defect-photos', false)
on conflict (id) do nothing;

drop policy if exists "defect_photos_select" on storage.objects;
create policy "defect_photos_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'defect-photos' and auth.role() = 'authenticated');

drop policy if exists "defect_photos_insert" on storage.objects;
create policy "defect_photos_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'defect-photos' and auth.role() = 'authenticated');

-- The app uploads with upsert (retrying a queued upload overwrites the same file), which needs update as well
drop policy if exists "defect_photos_update" on storage.objects;
create policy "defect_photos_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'defect-photos' and auth.role() = 'authenticated')
  with check (bucket_id = 'defect-photos' and auth.role() = 'authenticated');

-- ============================================================================
-- Realtime: office sees new defects without refreshing
-- ============================================================================

do $$
declare
  t text;
begin
  foreach t in array array['defects', 'projects', 'appointments', 'lists'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
