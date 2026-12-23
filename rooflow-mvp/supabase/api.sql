-- Baudex API: inspector per project and an overview view for the read-only API.
-- Run this in the Supabase SQL Editor after schema.sql (and BEFORE deploying the app version that saves the inspector,
-- because the app then writes these columns). Safe to run again.

-- RGS+ number: see baudex-v2.sql
alter table public.projects add column if not exists rgs_referentie text not null default '';

-- Soft delete: see baudex-v3.sql
alter table public.projects add column if not exists deleted_at timestamptz;
alter table public.defects add column if not exists deleted_at timestamptz;

-- Inspector = name and e-mail of the signed-in user who created the project
alter table public.projects add column if not exists inspector_name  text not null default '';
alter table public.projects add column if not exists inspector_email text not null default '';
create index if not exists projects_inspector_email_idx on public.projects (inspector_email);

-- One row per project with the derived inspection status and date:
--   status: 'open' (no defects), 'te_controleren' (at least one defect still to be checked), 'gecontroleerd'
--           (nothing to check, not everything final) or 'definitief' (all defects final)
--   inspection_date: date of the first registered defect; without defects the first appointment; else the creation date
-- (drop + create: the view must be rebuilt when columns are added to projects; see baudex-v2.sql)
drop view if exists public.inspection_overview;
create view public.inspection_overview with (security_invoker = true) as
select
  p.*,
  coalesce(d.defect_count, 0)::int    as defect_count,
  coalesce(d.final_count, 0)::int     as definitief_count,
  case
    when coalesce(d.defect_count, 0) = 0 then 'open'
    when d.to_check_count > 0 then 'te_controleren'
    when d.checked_count > 0 then 'gecontroleerd'
    else 'definitief'
  end as status,
  coalesce(d.first_defect_at::date, a.first_appointment, p.created_at::date) as inspection_date
from public.projects p
left join (
  select project_id,
         count(*)                                           as defect_count,
         count(*) filter (where status = 'Definitief')      as final_count,
         count(*) filter (where status = 'Te controleren')  as to_check_count,
         count(*) filter (where status = 'Gecontroleerd')   as checked_count,
         min(created_at)                                    as first_defect_at
  from public.defects
  where deleted_at is null
  group by project_id
) d on d.project_id = p.id
left join (
  select project_id, min(date) as first_appointment
  from public.appointments
  group by project_id
) a on a.project_id = p.id;

-- Only the API (service role) reads this view
revoke all on public.inspection_overview from anon, authenticated;
grant select on public.inspection_overview to service_role;
