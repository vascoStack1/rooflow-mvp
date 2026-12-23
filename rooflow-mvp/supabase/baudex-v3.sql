-- Baudex wishes round 3: soft delete (deleted_at). Run this once in the Supabase SQL Editor, BEFORE deploying the matching app + API.
-- Safe to run again. Requires baudex-v2.sql (the touch_project trigger and the inspection_overview view).

-- 1. deleted_at on projects, roof sections and defects: the app sets it instead of deleting the row
alter table public.projects      add column if not exists deleted_at timestamptz;
alter table public.roof_sections add column if not exists deleted_at timestamptz;
alter table public.defects       add column if not exists deleted_at timestamptz;

create index if not exists projects_deleted_idx      on public.projects (deleted_at);
create index if not exists roof_sections_deleted_idx on public.roof_sections (deleted_at);
create index if not exists defects_deleted_idx       on public.defects (deleted_at);

-- 2. Setting deleted_at on a roof section or defect is an update: the touch_project trigger (baudex-v2.sql) already
--    updates projects.updated_at, so "bijgewerkt_op" of the inspection moves along. Check that the trigger exists:
--    select tgname from pg_trigger where tgrelid = 'public.defects'::regclass and not tgisinternal;

-- 3. Rebuild the overview view: counts ignore deleted defects, and deleted_at of the project is part of the view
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

revoke all on public.inspection_overview from anon, authenticated;
grant select on public.inspection_overview to service_role;
