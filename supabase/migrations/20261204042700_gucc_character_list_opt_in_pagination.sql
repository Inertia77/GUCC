CREATE OR REPLACE FUNCTION public.app_search_characters(p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_keyword text := nullif(trim(p_payload->>'keyword'), '');
  v_game_code text := nullif(trim(p_payload->>'game_code'), '');
  v_limit int := least(greatest(coalesce((p_payload->>'limit')::int, 120), 1), 1000);
  v_result jsonb;
  v_paged boolean := coalesce(p_payload->>'page_mode','') = 'true';
  v_offset integer := case when v_paged then greatest(coalesce((p_payload->>'offset')::int,0),0) else 0 end;
  v_total bigint;
  v_research text := nullif(upper(regexp_replace(trim(coalesce(p_payload->>'research_status','')), '^\d+\s*[-_.：:]\s*', '')), '');
  v_build text := nullif(upper(regexp_replace(trim(coalesce(p_payload->>'build_status','')), '^\d+\s*[-_.：:]\s*', '')), '');
begin
  select coalesce(jsonb_agg(to_jsonb(x) - 'page_total' order by x.release_date desc nulls last, x.character_name, x.id), '[]'::jsonb), coalesce(max(x.page_total),0) into v_result, v_total
  from (
    select
      c.id,
      case when v_paged then count(*) over () else null end as page_total,
      c.name as character_name,
      c.full_name,
      c.release_date,
      g.short_code as game_code,
      coalesce(g.title, g.code, g.short_code) as game_title,
      c.element, c.profession, c.sex, c.rarity, c.note,
      cp.research_status, cp.build_status, cp.progress_note as research_note,
      ce.like_level, ce.role_type, ce.power_rank, ce.note as evaluation_note,
      coalesce((
        select jsonb_object_agg(cn.lang, cn.name order by cn.lang)
        from public.character_names cn
        where cn.character_id = c.id
          and cn.lang in ('en', 'jp', 'kr')
      ), '{}'::jsonb) as names,
      coalesce((
        select jsonb_agg(jsonb_build_object('title', r.title, 'url', r.url, 'relation_type', rr.relation_type))
        from public.resource_relations rr
        join public.resources r on r.id = rr.resource_id
        where rr.entity_type = 'character' and rr.entity_id = c.id
      ), '[]'::jsonb) as links
    from public.characters c
    left join public.games g on g.id = c.game_id
    left join public.character_progress cp on cp.character_id = c.id
    left join lateral (
      select * from public.character_evaluations ce0
      where ce0.character_id = c.id
      order by case when ce0.context = 'current' then 0 else 1 end,
               ce0.created_at desc nulls last
      limit 1
    ) ce on true
    where (coalesce(p_payload->>'db_scope','') <> 'SA' OR exists (select 1 from public.game_play_policies gp where gp.game_id=g.id and gp.play_tier in (1,2))) and (v_game_code is null or g.short_code = v_game_code or g.code = v_game_code or g.title = v_game_code)
      and (
        v_keyword is null
        or c.name ilike '%' || v_keyword || '%'
        or coalesce(c.full_name, '') ilike '%' || v_keyword || '%'
        or coalesce(g.title, '') ilike '%' || v_keyword || '%'
        or coalesce(c.rarity, '') ilike '%' || v_keyword || '%'
        or coalesce(cp.research_status, '') ilike '%' || v_keyword || '%'
        or coalesce(cp.build_status, '') ilike '%' || v_keyword || '%'
        or exists (
          select 1 from public.character_names cn_search
          where cn_search.character_id = c.id
            and cn_search.name ilike '%' || v_keyword || '%'
        )
      )
      and (not v_paged or v_research is null or upper(regexp_replace(trim(coalesce(cp.research_status,'')), '^\d+\s*[-_.：:]\s*', '')) = v_research)
      and (not v_paged or v_build is null or upper(regexp_replace(trim(coalesce(cp.build_status,'')), '^\d+\s*[-_.：:]\s*', '')) = v_build)
    order by c.release_date desc nulls last, c.name, c.id
    limit v_limit offset v_offset
  ) x;
  if v_paged then
    return jsonb_build_object('rows',v_result,'total',v_total,'offset',v_offset);
  end if;
  return v_result;
end $function$;

-- Retain existing Edge Function service-role-only execution boundary.
revoke all on function public.app_search_characters(jsonb) from public, anon, authenticated;
grant execute on function public.app_search_characters(jsonb) to service_role;
