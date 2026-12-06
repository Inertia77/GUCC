-- Opt-in compact research overview through the existing authenticated Edge/RPC path.
DO $overview$
DECLARE d text;
  marker constant text := '  if p_payload->>''db_scope'' in (''SA'',''SAG'') and p_payload->>''db_catalog'' = ''true'' then';
  addition constant text := $body$
  if p_payload->>'db_scope' = 'SAG' and p_payload->>'db_overview' = 'true' then
    return (
      select coalesce(jsonb_agg(jsonb_build_object(
        'game_code',coalesce(g.short_code,g.code),'game_title',g.title,'play_tier',gp.play_tier,
        'characters',(select count(*) from public.characters c where c.game_id=g.id),
        'parties',(select count(*) from public.parties p where p.game_id=g.id),
        'mechanisms',(select count(*) from public.mechanisms m where m.game_id=g.id),
        'versions',(select count(*) from public.game_versions v where v.game_id=g.id),
        'missing_release_date',(select count(*) from public.characters c where c.game_id=g.id and c.release_date is null),
        'missing_mechanism_verification',(select count(*) from public.mechanisms m where m.game_id=g.id and m.verified_at is null),
        'matrix',(select coalesce(jsonb_agg(jsonb_build_object('research',x.research,'build',x.build,'count',x.n)), '[]'::jsonb)
          from (select coalesce(cp.research_status,'待核实') research, coalesce(cp.build_status,'待核实') build,count(*) n
            from public.characters c left join public.character_progress cp on cp.character_id=c.id where c.game_id=g.id group by 1,2) x)
      ) order by gp.play_tier,gp.sort_order,g.title),'[]'::jsonb)
      from public.games g join public.game_play_policies gp on gp.game_id=g.id where gp.play_tier in (1,2,3)
    );
  end if;
$body$;
BEGIN
  select pg_get_functiondef('public.app_search_versions(jsonb)'::regprocedure) into d;
  if strpos(d,'p_payload->>''db_overview'' = ''true''')>0 then return; end if;
  if strpos(d,marker)=0 then raise exception 'SAG catalog precondition failed'; end if;
  execute replace(d,marker,addition||marker);
END $overview$;
