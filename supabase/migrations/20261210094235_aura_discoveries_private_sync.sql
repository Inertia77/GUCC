create table gucc_private.aura_discoveries (
 owner_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null,
 content text not null,
 created_at timestamptz not null,
 deleted_at timestamptz,
 primary key(owner_id,id),
 constraint aura_discovery_content_check check ((deleted_at is null and char_length(btrim(content)) between 1 and 2000) or (deleted_at is not null and content=''))
);
alter table gucc_private.aura_discoveries enable row level security;
revoke all on gucc_private.aura_discoveries from public,anon,authenticated;
create function gucc_private.aura_discovery_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_owner uuid:=auth.uid();
 v_id uuid;
 v_content text;
 v_created timestamptz;
 v_row gucc_private.aura_discoveries%rowtype;
begin
 if v_owner is null or not exists(select 1 from public.app_users where user_id=v_owner and is_active=true) then
  raise exception 'GUCC authorization required' using errcode='42501';
 end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'text',content,'createdAt',created_at,'deletedAt',deleted_at) order by created_at desc,id) from gucc_private.aura_discoveries where owner_id=v_owner),'[]'::jsonb);
 end if;
 v_id:=(p_payload->>'id')::uuid;
 if v_id is null then raise exception 'Discovery id required'; end if;
 if p_action='save' then
  v_content:=btrim(coalesce(p_payload->>'text',''));
  v_created:=(p_payload->>'createdAt')::timestamptz;
  if char_length(v_content) not between 1 and 2000 or v_created is null then raise exception 'Discovery content or date invalid'; end if;
  insert into gucc_private.aura_discoveries(owner_id,id,content,created_at) values(v_owner,v_id,v_content,v_created) on conflict(owner_id,id) do nothing;
  select * into v_row from gucc_private.aura_discoveries where owner_id=v_owner and id=v_id;
  if v_row.deleted_at is null and (v_row.content<>v_content or v_row.created_at<>v_created) then raise exception 'Discovery id conflict'; end if;
 elsif p_action='delete' then
  update gucc_private.aura_discoveries set content='',deleted_at=coalesce(deleted_at,now()) where owner_id=v_owner and id=v_id returning * into v_row;
  if not found then raise exception 'Discovery not found' using errcode='P0002'; end if;
 else raise exception 'Unsupported discovery action';
 end if;
 return jsonb_build_object('id',v_row.id,'text',v_row.content,'createdAt',v_row.created_at,'deletedAt',v_row.deleted_at);
end $$;
revoke all on function gucc_private.aura_discovery_action(text,jsonb) from public,anon,authenticated;
grant execute on function gucc_private.aura_discovery_action(text,jsonb) to authenticated;
create function public.aura_discovery_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select gucc_private.aura_discovery_action(p_action,p_payload); $$;
revoke all on function public.aura_discovery_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.aura_discovery_action(text,jsonb) to authenticated;
