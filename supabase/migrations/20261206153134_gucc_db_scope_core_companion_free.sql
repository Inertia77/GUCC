-- Backward-compatible scoped catalog and queries: SA stays tiers 1-2; SAG includes tier 3.
DO $scope$
DECLARE
  fn text;
  d text;
  old_filter constant text := '(coalesce(p_payload->>''db_scope'','''') <> ''SA'' OR exists (select 1 from public.game_play_policies gp where gp.game_id=g.id and gp.play_tier in (1,2)))';
  new_filter constant text := '(coalesce(p_payload->>''db_scope'','''') not in (''SA'',''SAG'') OR exists (select 1 from public.game_play_policies gp where gp.game_id=g.id and (gp.play_tier in (1,2) or (p_payload->>''db_scope'' = ''SAG'' and gp.play_tier=3))))';
BEGIN
  FOREACH fn IN ARRAY ARRAY['app_search_characters','app_search_parties','app_search_mechanisms','app_search_versions'] LOOP
    SELECT pg_get_functiondef(to_regprocedure('public.'||fn||'(jsonb)')) INTO d;
    IF d IS NULL THEN RAISE EXCEPTION 'Missing function %',fn; END IF;
    IF strpos(d,new_filter)>0 THEN CONTINUE; END IF;
    IF strpos(d,old_filter)=0 THEN RAISE EXCEPTION 'Scope precondition failed: %',fn; END IF;
    d := replace(d,old_filter,new_filter);
    IF fn='app_search_versions' THEN
      IF strpos(d,'p_payload->>''db_scope'' = ''SA'' and p_payload->>''db_catalog'' = ''true''')=0 OR strpos(d,'where gp.play_tier in (1,2));')=0 THEN
        RAISE EXCEPTION 'Catalog precondition failed';
      END IF;
      d := replace(d,'p_payload->>''db_scope'' = ''SA'' and p_payload->>''db_catalog'' = ''true''','p_payload->>''db_scope'' in (''SA'',''SAG'') and p_payload->>''db_catalog'' = ''true''');
      d := replace(d,'where gp.play_tier in (1,2));','where (gp.play_tier in (1,2) or (p_payload->>''db_scope'' = ''SAG'' and gp.play_tier=3)));');
    END IF;
    EXECUTE d;
  END LOOP;
END $scope$;
