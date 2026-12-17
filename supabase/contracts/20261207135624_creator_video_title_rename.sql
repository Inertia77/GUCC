-- Release candidate: apply as a tracked Supabase migration only after isolated tests pass.
-- Synchronize explicitly edited video names in the existing CAS snapshot transaction.
-- No row is updated by installing this function. No IDs, branches, files, outcomes or locks change.
CREATE OR REPLACE FUNCTION gucc_private.creator_workspace_snapshot_videos()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v jsonb; merged jsonb; old_title text; new_title text;
BEGIN
 FOR v IN SELECT value FROM jsonb_array_elements(coalesce(new.project_data->'videos','[]')) LOOP
  IF coalesce(v->>'videoId','')='' OR length(v->>'videoId')>120 THEN RAISE EXCEPTION 'INVALID_VIDEO_ID'; END IF;
  INSERT INTO public.creator_video_workspaces(project_id,video_id,owner_user_id,title,legacy_branch)
   VALUES(new.project_id,v->>'videoId',new.owner_user_id,left(coalesce(nullif(v->>'name',''),nullif(v->>'title',''),v->>'videoId'),240),coalesce(v->>'branch',v->>'videoId')) ON CONFLICT DO NOTHING;
  IF TG_OP='UPDATE' THEN
   old_title:=NULL;
   SELECT nullif(btrim(coalesce(nullif(x->>'name',''),x->>'title','')),'') INTO old_title
    FROM jsonb_array_elements(coalesce(old.project_data->'videos','[]')) x
    WHERE x->>'videoId'=v->>'videoId' LIMIT 1;
   new_title:=nullif(btrim(coalesce(nullif(v->>'name',''),v->>'title','')),'');
   -- Do not silently reconcile legacy mismatches or overwrite a canonical title on an unchanged snapshot.
   IF old_title IS NOT NULL AND new_title IS NOT NULL AND new_title IS DISTINCT FROM old_title
      AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(coalesce(new.project_data->'history','[]')) h
        WHERE h->>'action'='VIDEO_TITLE_EDITED' AND h->>'videoId'=v->>'videoId'
          AND h->>'name'=new_title AND nullif(h->>'requestId','') IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(old.project_data->'history','[]')) prev WHERE prev->>'requestId'=h->>'requestId')
      ) THEN
    IF length(new_title)>240 THEN RAISE EXCEPTION 'INVALID_VIDEO_TITLE' USING ERRCODE='22023'; END IF;
    UPDATE public.creator_video_workspaces
    SET title=new_title
    WHERE project_id=new.project_id AND video_id=v->>'videoId' AND owner_user_id=new.owner_user_id
      AND title IS DISTINCT FROM new_title;
   END IF;
  END IF;
 END LOOP;
 SELECT coalesce(jsonb_agg(coalesce((SELECT x FROM jsonb_array_elements(coalesce(new.project_data->'videos','[]')) x WHERE x->>'videoId'=w.video_id LIMIT 1),
  jsonb_build_object('videoId',w.video_id,'branch',coalesce(w.legacy_branch,w.video_id),'name',w.title)) ORDER BY w.created_at,w.video_id),'[]') INTO merged
  FROM public.creator_video_workspaces w WHERE w.project_id=new.project_id AND w.owner_user_id=new.owner_user_id;
 new.project_data=jsonb_set(new.project_data,'{videos}',merged);
 RETURN new;
END $function$;
REVOKE ALL ON FUNCTION gucc_private.creator_workspace_snapshot_videos() FROM public,anon,authenticated;
