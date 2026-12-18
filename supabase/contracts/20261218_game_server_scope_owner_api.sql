-- GUCC owner-only game-region RPCs. No direct table privileges or anonymous reads.
create or replace function public.app_list_game_server_scopes()
returns jsonb language plpgsql security definer set search_path = '' as $body$
begin
 if auth.uid() is null or not exists
   (select 1 from public.app_users where user_id=auth.uid() and is_active=true and role='owner')
 then raise exception 'GUCC owner authorization required' using errcode='42501'; end if;
 return coalesce((
  select jsonb_agg(jsonb_build_object(
   'game_key',p.game_key,'game_name',p.game_name,'game_kind',p.game_kind,
   'play_tier',p.play_tier,'server_scope',p.server_scope,'updated_at',p.updated_at
  ) order by p.sort_order,p.game_key)
  from public.game_play_policies p
 ),'[]'::jsonb);
end $body$;

create or replace function public.app_update_game_server_scope(
 p_game_key text,p_server_scope text,p_expected_updated_at timestamptz
) returns jsonb language plpgsql security definer set search_path = '' as $body$
declare existing public.game_play_policies%rowtype;
declare changed public.game_play_policies%rowtype;
begin
 if auth.uid() is null or not exists
   (select 1 from public.app_users where user_id=auth.uid() and is_active=true and role='owner')
 then raise exception 'GUCC owner authorization required' using errcode='42501'; end if;
 if p_server_scope is not null and p_server_scope not in ('CN','GLOBAL')
 then raise exception 'Unsupported region' using errcode='23514';end if;
 select * into existing from public.game_play_policies where game_key=p_game_key for update;
 if not found then raise exception 'Game not found' using errcode='P0002';end if;
 if p_server_scope is not null and existing.game_kind<>'live_service'
 then raise exception 'Only live-service games can have a region' using errcode='23514';end if;
 if existing.updated_at is distinct from p_expected_updated_at
 then raise exception 'Game policy changed; reload' using errcode='40001';end if;
 update public.game_play_policies set server_scope=p_server_scope,updated_at=clock_timestamp()
 where game_key=p_game_key returning * into changed;
 return jsonb_build_object('game_key',changed.game_key,'game_name',changed.game_name,
  'game_kind',changed.game_kind,'play_tier',changed.play_tier,
  'server_scope',changed.server_scope,'updated_at',changed.updated_at);
end $body$;
revoke all on function public.app_list_game_server_scopes() from public,anon;
revoke all on function public.app_update_game_server_scope(text,text,timestamptz) from public,anon;
grant execute on function public.app_list_game_server_scopes() to authenticated;
grant execute on function public.app_update_game_server_scope(text,text,timestamptz) to authenticated;
