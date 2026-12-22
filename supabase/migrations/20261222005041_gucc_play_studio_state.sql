create table public.play_studio_state (
 owner_id uuid primary key default auth.uid() references auth.users(id),
 version uuid not null,
 payload jsonb not null check (jsonb_typeof(payload)='object' and payload ?& array['policies','active','history']
 and jsonb_typeof(payload->'policies')='array' and jsonb_typeof(payload->'history')='array'
 and jsonb_typeof(payload->'active') in ('null','object') and octet_length(payload::text)<=8388608)
);
alter table public.play_studio_state enable row level security;
revoke all on table public.play_studio_state from public, anon, authenticated;
grant select, insert, update(version,payload) on public.play_studio_state to authenticated;
-- Reuse the active owner check in the existing region RPC. No game configuration is copied.
create policy play_studio_owner on public.play_studio_state for all to authenticated
using (owner_id=(select auth.uid()) and (select public.app_list_game_server_scopes()) is not null)
with check (owner_id=(select auth.uid()) and (select public.app_list_game_server_scopes()) is not null);
