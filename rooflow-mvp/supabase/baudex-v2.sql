-- Baudex wishes (RGS+ number, fixed codes, optional count, bijgewerkt_op / updated_since).
-- Run this once in the Supabase SQL Editor, BEFORE deploying the app version that saves these fields. Safe to run again.

-- 1. RGS+ number per project (optional)
alter table public.projects add column if not exists rgs_referentie text not null default '';

-- 2. Fixed codes stored with each defect (category BAL, part BAL-TEG, defect BAL-TEG-01; empty for own text)
alter table public.defects add column if not exists category_code  text not null default '';
alter table public.defects add column if not exists component_code text not null default '';
alter table public.defects add column if not exists defect_code    text not null default '';

-- 3. Count is empty until the inspector fills it in (no default 1)
alter table public.defects alter column count drop not null;
alter table public.defects alter column count drop default;

-- 4. Changes to roof sections and defects (and their photos: photo_path) update the inspection's updated_at
create or replace function public.touch_project()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  pid uuid;
begin
  pid := case when tg_op = 'DELETE' then old.project_id else new.project_id end;
  if pid is not null then
    update public.projects set updated_at = now() where id = pid;
  end if;
  return null;
end;
$$;

drop trigger if exists touch_project on public.roof_sections;
create trigger touch_project after insert or update or delete on public.roof_sections
  for each row execute function public.touch_project();
drop trigger if exists touch_project on public.defects;
create trigger touch_project after insert or update or delete on public.defects
  for each row execute function public.touch_project();

create index if not exists projects_updated_idx on public.projects (updated_at);

-- 5. The overview view has to be rebuilt to include the new project column (select p.* is expanded when the view is created)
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
  group by project_id
) d on d.project_id = p.id
left join (
  select project_id, min(date) as first_appointment
  from public.appointments
  group by project_id
) a on a.project_id = p.id;

revoke all on public.inspection_overview from anon, authenticated;
grant select on public.inspection_overview to service_role;
