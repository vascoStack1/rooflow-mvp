-- Set a user's role. Run in the Supabase SQL Editor (it runs with the rights needed to change auth.users).
-- Replace the e-mail address, then run one of the statements.

-- Kantoor: may manage the lists, sees the office view and the Baudex export
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"kantoor"}'
where email = 'ellen@example.nl';

-- Dakdekker (also the default when there is no role)
-- update auth.users
-- set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"dakdekker"}'
-- where email = 'jan@example.nl';

-- Check:
-- select email, raw_app_meta_data ->> 'role' as role, raw_user_meta_data ->> 'name' as name from auth.users order by email;

-- The user's name is shown from user_metadata.name (Authentication -> Users -> user -> user_metadata): {"name": "Ellen de Groot"}
-- Roles only reach the app after the user signs out and in again.
