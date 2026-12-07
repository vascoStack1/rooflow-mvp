-- RooFlow roles: only "kantoor" may change the managed lists.
-- Run this in the Supabase SQL Editor after schema.sql. Safe to run again.
--
-- The role comes from the user's metadata (Authentication -> Users -> user -> user_metadata):
--   { "name": "Ellen de Groot", "role": "kantoor" }     -- kantoor
--   { "name": "Jan de Vries",   "role": "dakdekker" }   -- dakdekker (also the default when there is no role)
--
-- Note: user_metadata can be edited by the signed-in user themselves (supabase.auth.updateUser).
-- If roofers must not be able to give themselves the role "kantoor", store the role in app_metadata instead
-- (only editable with the service role) and replace 'user_metadata' by 'app_metadata' below and in the app (toSession).

-- Reading the lists stays open for every signed-in user (policy "lists_select" from schema.sql).

drop policy if exists "lists_insert" on public.lists;
drop policy if exists "lists_update" on public.lists;
drop policy if exists "lists_delete" on public.lists;
drop policy if exists "lists_insert_kantoor" on public.lists;
drop policy if exists "lists_update_kantoor" on public.lists;
drop policy if exists "lists_delete_kantoor" on public.lists;

create policy "lists_insert_kantoor" on public.lists
  for insert to authenticated
  with check (auth.jwt() -> 'user_metadata' ->> 'role' = 'kantoor');

create policy "lists_update_kantoor" on public.lists
  for update to authenticated
  using (auth.jwt() -> 'user_metadata' ->> 'role' = 'kantoor')
  with check (auth.jwt() -> 'user_metadata' ->> 'role' = 'kantoor');

create policy "lists_delete_kantoor" on public.lists
  for delete to authenticated
  using (auth.jwt() -> 'user_metadata' ->> 'role' = 'kantoor');
