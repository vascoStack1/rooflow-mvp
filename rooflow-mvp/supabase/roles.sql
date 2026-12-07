-- RooFlow roles: only "kantoor" may change the managed lists.
-- Run this in the Supabase SQL Editor after schema.sql. Safe to run again.
--
-- The role is read from app_metadata.role (see set-role.sql). Unlike user_metadata, app_metadata cannot be changed by
-- the signed-in user, so a roofer cannot make themselves "kantoor". No role, or any other value, means "dakdekker".
-- A changed role reaches the user's token the next time it is refreshed: sign out and in again to apply it at once.

-- Reading the lists stays open for every signed-in user (policy "lists_select" from schema.sql).

drop policy if exists "lists_insert" on public.lists;
drop policy if exists "lists_update" on public.lists;
drop policy if exists "lists_delete" on public.lists;
drop policy if exists "lists_insert_kantoor" on public.lists;
drop policy if exists "lists_update_kantoor" on public.lists;
drop policy if exists "lists_delete_kantoor" on public.lists;

create policy "lists_insert_kantoor" on public.lists
  for insert to authenticated
  with check (auth.jwt() -> 'app_metadata' ->> 'role' = 'kantoor');

create policy "lists_update_kantoor" on public.lists
  for update to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' = 'kantoor')
  with check (auth.jwt() -> 'app_metadata' ->> 'role' = 'kantoor');

create policy "lists_delete_kantoor" on public.lists
  for delete to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' = 'kantoor');
