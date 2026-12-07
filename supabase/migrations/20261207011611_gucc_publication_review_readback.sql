-- Extend the existing owner-scoped publication history projection only.
CREATE OR REPLACE FUNCTION gucc_private.creator_publication_history(p_project_id text,p_video_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
 IF NOT gucc_private.creator_workspace_owns_project(p_project_id,auth.uid()) THEN
   RAISE EXCEPTION 'OWNER_ACCESS_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN COALESCE((SELECT jsonb_agg((to_jsonb(p)-'owner_user_id')||jsonb_build_object(
   'manual_review_snapshots',COALESCE((SELECT jsonb_agg(r.report ORDER BY r.metrics_captured_through DESC,r.performance_report_id)
     FROM public.creator_performance_reports r
     WHERE r.publication_id=p.publication_id AND r.project_id=p.project_id
       AND r.owner_user_id=auth.uid() AND r.report_key LIKE 'MANUAL:'||p.publication_id||':%'),'[]'::jsonb))
   ORDER BY p.created_at DESC,p.publication_id DESC)
 FROM public.creator_publications p
 WHERE p.project_id=p_project_id AND p.video_id=p_video_id AND p.owner_user_id=auth.uid()),'[]'::jsonb);
END $function$;
